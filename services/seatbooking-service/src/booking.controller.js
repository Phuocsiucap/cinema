import { v4 as uuidv4 } from 'uuid';
import db from './database.js';
import { evaluatePromotion } from './promotion.controller.js';

function buildQrUrl(seatBookingId, bookingId) {
    const payload = JSON.stringify({ seat_booking_id: seatBookingId, booking_id: bookingId });
    return `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(payload)}`;
}

async function expireStalePendingBookings(client, showtimeId) {
    await client.query(
        `UPDATE bookings
         SET status = 'CANCELLED', updated_at = NOW()
         WHERE showtime_id = $1
           AND status = 'PENDING'
           AND created_at < NOW() - INTERVAL '15 minutes'`,
        [showtimeId]
    );
}

/**
 * Lightweight DB-backed seat check (replaces fragile Redis seat lock)
 */
export async function lockSeat(req, res) {
    try {
        const { showtime_id, seat_ids } = req.body;
        if (!showtime_id || !Array.isArray(seat_ids) || seat_ids.length === 0) {
            return res.status(400).json({ success: false, message: 'Thiếu thông tin ghế hoặc suất chiếu' });
        }

        const existing = await db.query(
            `SELECT sb.seat_id
             FROM seat_bookings sb
             JOIN bookings b ON sb.booking_id = b.id
             WHERE sb.showtime_id = $1
               AND sb.seat_id = ANY($2)
               AND (b.status = 'CONFIRMED' OR (b.status = 'PENDING' AND b.created_at >= NOW() - INTERVAL '15 minutes'))`,
            [showtime_id, seat_ids]
        );

        if (existing.rows.length > 0) {
            const bookedIds = new Set(existing.rows.map((r) => r.seat_id));
            return res.status(409).json({
                success: false,
                message: 'Một số ghế vừa được người khác đặt.',
                failed_seats: seat_ids
                    .filter((id) => bookedIds.has(id))
                    .map((seat_id) => ({ seat_id, reason: 'Ghế đã được đặt' })),
            });
        }

        return res.json({
            success: true,
            message: 'Ghế khả dụng',
            locked_seats: seat_ids,
            failed_seats: [],
        });
    } catch (error) {
        console.error('Error checking seat availability:', error);
        return res.status(500).json({ success: false, message: 'Lỗi kiểm tra ghế' });
    }
}

export async function unlockSeat(req, res) {
    const { seat_ids = [] } = req.body || {};
    return res.json({
        success: true,
        message: 'Đã giải phóng ghế chọn tạm',
        unlocked_seats: seat_ids,
        failed_seats: [],
    });
}

/**
 * Create booking (supports atomic 1-step checkout when payment_method or auto_confirm is passed)
 */
export async function createBooking(req, res) {
    const client = await db.getClient();
    try {
        const {
            showtime_id,
            seat_ids,
            promotion_code,
            payment_method,
            transaction_reference,
            auto_confirm = false,
        } = req.body;
        const user_id = req.headers['x-user-id'];

        if (!showtime_id || !Array.isArray(seat_ids) || seat_ids.length === 0 || !user_id) {
            return res.status(400).json({
                success: false,
                message: 'Thiếu thông tin bắt buộc: showtime_id, seat_ids, user_id',
            });
        }

        await client.query('BEGIN');

        // Serialize concurrent bookings on the same showtime using row-level lock
        const showtimeRes = await client.query(
            'SELECT id, price FROM showtimes WHERE id = $1 FOR UPDATE',
            [showtime_id]
        );
        if (showtimeRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ success: false, message: 'Suất chiếu không tồn tại' });
        }

        await expireStalePendingBookings(client, showtime_id);

        const basePrice = Number(showtimeRes.rows[0].price);

        const seatsRes = await client.query(
            'SELECT id, row, number, seat_type FROM seats WHERE id = ANY($1) AND is_active = true',
            [seat_ids]
        );
        if (seatsRes.rows.length !== seat_ids.length) {
            await client.query('ROLLBACK');
            return res.status(400).json({ success: false, message: 'Một số ghế không hợp lệ hoặc đang bảo trì' });
        }

        const conflictRes = await client.query(
            `SELECT sb.seat_id
             FROM seat_bookings sb
             JOIN bookings b ON sb.booking_id = b.id
             WHERE sb.showtime_id = $1
               AND sb.seat_id = ANY($2)
               AND b.status IN ('CONFIRMED', 'PENDING')`,
            [showtime_id, seat_ids]
        );
        if (conflictRes.rows.length > 0) {
            await client.query('ROLLBACK');
            return res.status(409).json({
                success: false,
                message: 'Ghế bạn chọn vừa có người đặt trước. Vui lòng chọn ghế khác.',
                booked_seats: conflictRes.rows.map((r) => r.seat_id),
            });
        }

        let totalAmount = 0;
        const seatPrices = seatsRes.rows.map((seat) => {
            const price = seat.seat_type === 'VIP' ? Math.round(basePrice * 1.25) : basePrice;
            totalAmount += price;
            return { seat_id: seat.id, seat_type: seat.seat_type, price };
        });

        let discountAmount = 0;
        let finalAmount = totalAmount;
        let appliedPromo = null;

        if (promotion_code && promotion_code.trim()) {
            try {
                const evalRes = await evaluatePromotion(client, promotion_code, totalAmount, seat_ids.length, true);
                discountAmount = evalRes.discountAmount;
                finalAmount = evalRes.finalAmount;
                appliedPromo = evalRes.promotion;
            } catch (promoErr) {
                await client.query('ROLLBACK');
                return res.status(400).json({ success: false, message: promoErr.message });
            }
        }

        const isInstantConfirm = Boolean(auto_confirm || payment_method);
        const initialStatus = isInstantConfirm ? 'CONFIRMED' : 'PENDING';
        const txRef = transaction_reference || (isInstantConfirm ? `TXN-${Date.now()}` : null);
        const bookingId = uuidv4();

        await client.query(
            `INSERT INTO bookings (
                id, user_id, showtime_id, total_amount, discount_amount,
                final_amount, promotion_code, status, payment_method, transaction_reference,
                created_at, updated_at
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW(),NOW())`,
            [
                bookingId,
                user_id,
                showtime_id,
                totalAmount,
                discountAmount,
                finalAmount,
                appliedPromo ? appliedPromo.code : null,
                initialStatus,
                payment_method || null,
                txRef,
            ]
        );

        const ratio = totalAmount > 0 ? finalAmount / totalAmount : 1;
        const createdSeats = [];

        for (const sp of seatPrices) {
            const sbId = uuidv4();
            const discountedPrice = Math.round(sp.price * ratio);
            const qrUrl = isInstantConfirm ? buildQrUrl(sbId, bookingId) : null;

            await client.query(
                `INSERT INTO seat_bookings (id, booking_id, seat_id, showtime_id, price, qr_code_url, is_used)
                 VALUES ($1, $2, $3, $4, $5, $6, false)`,
                [sbId, bookingId, sp.seat_id, showtime_id, discountedPrice, qrUrl]
            );

            createdSeats.push({
                seat_id: sp.seat_id,
                seat_type: sp.seat_type,
                original_price: sp.price,
                price: discountedPrice,
            });
        }

        if (appliedPromo) {
            await client.query(
                'UPDATE promotions SET used_count = used_count + 1, updated_at = NOW() WHERE id = $1',
                [appliedPromo.id]
            );
        }

        await client.query('COMMIT');

        return res.status(201).json({
            success: true,
            message: isInstantConfirm ? 'Đặt vé và thanh toán thành công!' : 'Tạo đơn đặt vé thành công',
            data: {
                booking_id: bookingId,
                showtime_id,
                seats: createdSeats,
                total_amount: totalAmount,
                discount_amount: discountAmount,
                final_amount: finalAmount,
                promotion_code: appliedPromo ? appliedPromo.code : null,
                status: initialStatus,
            },
        });
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error creating booking:', error);
        return res.status(500).json({ success: false, message: 'Lỗi hệ thống khi tạo đặt vé' });
    } finally {
        client.release();
    }
}

export async function confirmBooking(req, res) {
    const client = await db.getClient();
    try {
        const { bookingId } = req.params;
        const { payment_method = 'CREDIT_CARD', transaction_reference } = req.body || {};

        await client.query('BEGIN');
        const bookingRes = await client.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [bookingId]);
        if (bookingRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ success: false, message: 'Không tìm thấy đơn đặt vé' });
        }

        const booking = bookingRes.rows[0];
        if (booking.status === 'CONFIRMED') {
            await client.query('COMMIT');
            return res.json({
                success: true,
                message: 'Đơn đặt vé đã được xác nhận',
                data: { booking_id: bookingId, status: 'CONFIRMED' },
            });
        }
        if (booking.status !== 'PENDING') {
            await client.query('ROLLBACK');
            return res.status(400).json({ success: false, message: `Không thể xác nhận đơn ở trạng thái ${booking.status}` });
        }

        const txRef = transaction_reference || `TXN-${Date.now()}`;
        await client.query(
            `UPDATE bookings
             SET status = 'CONFIRMED', payment_method = $1, transaction_reference = $2, updated_at = NOW()
             WHERE id = $3`,
            [payment_method, txRef, bookingId]
        );

        const sbRes = await client.query('SELECT id FROM seat_bookings WHERE booking_id = $1', [bookingId]);
        for (const row of sbRes.rows) {
            await client.query('UPDATE seat_bookings SET qr_code_url = $1 WHERE id = $2', [
                buildQrUrl(row.id, bookingId),
                row.id,
            ]);
        }

        await client.query('COMMIT');
        return res.json({
            success: true,
            message: 'Thanh toán thành công',
            data: { booking_id: bookingId, status: 'CONFIRMED' },
        });
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('Error confirming booking:', error);
        return res.status(500).json({ success: false, message: 'Lỗi khi xác nhận thanh toán' });
    } finally {
        client.release();
    }
}

export async function cancelBooking(req, res) {
    try {
        const { bookingId } = req.params;
        const result = await db.query(
            `UPDATE bookings
             SET status = 'CANCELLED', updated_at = NOW()
             WHERE id = $1 AND status IN ('PENDING', 'CONFIRMED')
             RETURNING id`,
            [bookingId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy đơn có thể hủy' });
        }
        return res.json({ success: true, message: 'Đã hủy đơn đặt vé' });
    } catch (error) {
        console.error('Error cancelling booking:', error);
        return res.status(500).json({ success: false, message: 'Lỗi khi hủy vé' });
    }
}

async function formatBookingRow(booking) {
    const ticketsResult = await db.query(
        `SELECT sb.*, s.row, s.number, s.seat_type
         FROM seat_bookings sb
         JOIN seats s ON sb.seat_id = s.id
         WHERE sb.booking_id = $1
         ORDER BY s.row, s.number`,
        [booking.id]
    );

    return {
        id: booking.id,
        user_id: booking.user_id,
        showtime_id: booking.showtime_id,
        total_amount: parseFloat(booking.total_amount),
        discount_amount: parseFloat(booking.discount_amount || 0),
        final_amount: parseFloat(booking.final_amount ?? booking.total_amount),
        promotion_code: booking.promotion_code,
        promotion_title: booking.promotion_title,
        status: booking.status,
        payment_method: booking.payment_method,
        transaction_reference: booking.transaction_reference,
        created_at: booking.created_at,
        updated_at: booking.updated_at,
        showtime: {
            id: booking.showtime_id,
            start_time: booking.start_time,
            end_time: booking.end_time,
            price: parseFloat(booking.showtime_price),
            movie: {
                id: booking.movie_id,
                title: booking.movie_title,
                poster_url: booking.poster_url,
                duration_minutes: booking.duration_minutes,
            },
            room: {
                id: booking.room_id,
                name: booking.room_name,
                cinema: {
                    id: booking.cinema_id,
                    name: booking.cinema_name,
                    city: booking.cinema_city,
                },
            },
        },
        tickets: ticketsResult.rows.map((sb) => ({
            id: sb.id,
            seat_id: sb.seat_id,
            seat_row: sb.row,
            seat_number: sb.number,
            seat_type: sb.seat_type,
            price: parseFloat(sb.price),
            qr_code_url: sb.qr_code_url || buildQrUrl(sb.id, booking.id),
            is_used: sb.is_used,
        })),
        ticket_count: ticketsResult.rows.length,
        used_tickets: ticketsResult.rows.filter((t) => t.is_used).length,
        unused_tickets: ticketsResult.rows.filter((t) => !t.is_used).length,
    };
}

export async function getBooking(req, res) {
    try {
        const { bookingId } = req.params;
        const result = await db.query(
            `SELECT b.*,
                    s.start_time, s.end_time, s.price as showtime_price,
                    m.id as movie_id, m.title as movie_title, m.poster_url, m.duration_minutes,
                    r.id as room_id, r.name as room_name,
                    c.id as cinema_id, c.name as cinema_name, c.city as cinema_city,
                    p.title as promotion_title
             FROM bookings b
             JOIN showtimes s ON b.showtime_id = s.id
             JOIN movies m ON s.movie_id = m.id
             JOIN cinema_rooms r ON s.room_id = r.id
             JOIN cinemas c ON r.cinema_id = c.id
             LEFT JOIN promotions p ON b.promotion_code = p.code
             WHERE b.id = $1`,
            [bookingId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy vé' });
        }
        return res.json({ success: true, data: await formatBookingRow(result.rows[0]) });
    } catch (error) {
        console.error('Error getting booking:', error);
        return res.status(500).json({ success: false, message: 'Lỗi tải chi tiết vé' });
    }
}

export async function getUserBookings(req, res) {
    try {
        const user_id = req.headers['x-user-id'];
        const { status, limit = 20, offset = 0 } = req.query;
        if (!user_id) {
            return res.status(401).json({ success: false, message: 'Chưa xác thực người dùng' });
        }

        const params = [user_id];
        let statusClause = '';
        if (status && status !== 'all') {
            params.push(status);
            statusClause = ` AND b.status = $${params.length}`;
        }

        const query = `
            SELECT b.*,
                   s.start_time, s.end_time, s.price as showtime_price,
                   m.id as movie_id, m.title as movie_title, m.poster_url, m.duration_minutes,
                   r.id as room_id, r.name as room_name,
                   c.id as cinema_id, c.name as cinema_name, c.city as cinema_city,
                   p.title as promotion_title
            FROM bookings b
            JOIN showtimes s ON b.showtime_id = s.id
            JOIN movies m ON s.movie_id = m.id
            JOIN cinema_rooms r ON s.room_id = r.id
            JOIN cinemas c ON r.cinema_id = c.id
            LEFT JOIN promotions p ON b.promotion_code = p.code
            WHERE b.user_id = $1 ${statusClause}
            ORDER BY b.created_at DESC
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}
        `;

        const lim = Math.min(100, Math.max(1, parseInt(limit) || 20));
        const off = Math.max(0, parseInt(offset) || 0);
        const rows = (await db.query(query, [...params, lim, off])).rows;
        const bookings = await Promise.all(rows.map(formatBookingRow));

        return res.json({
            success: true,
            data: bookings,
        });
    } catch (error) {
        console.error('Error getting user bookings:', error);
        return res.status(500).json({ success: false, message: 'Lỗi tải danh sách vé của bạn' });
    }
}

export async function getBookedSeats(req, res) {
    try {
        const { showtimeId } = req.params;
        const result = await db.query(
            `SELECT sb.seat_id
             FROM seat_bookings sb
             JOIN bookings b ON sb.booking_id = b.id
             WHERE sb.showtime_id = $1
               AND (b.status = 'CONFIRMED' OR (b.status = 'PENDING' AND b.created_at >= NOW() - INTERVAL '15 minutes'))`,
            [showtimeId]
        );
        return res.json({
            success: true,
            data: {
                showtime_id: showtimeId,
                booked_seats: result.rows.map((r) => r.seat_id),
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'Lỗi tải ghế đã đặt' });
    }
}

export async function checkinBooking(req, res) {
    try {
        const { bookingId } = req.params;
        const bookingRes = await db.query('SELECT id, status FROM bookings WHERE id = $1', [bookingId]);
        if (bookingRes.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy mã đặt vé' });
        }
        if (bookingRes.rows[0].status !== 'CONFIRMED') {
            return res.status(400).json({
                success: false,
                message: `Vé chưa được thanh toán (Trạng thái: ${bookingRes.rows[0].status})`,
            });
        }

        await db.query('UPDATE seat_bookings SET is_used = true WHERE booking_id = $1', [bookingId]);
        return res.json({ success: true, message: 'Check-in toàn bộ vé thành công!' });
    } catch (error) {
        console.error('Error checking in booking:', error);
        return res.status(500).json({ success: false, message: 'Lỗi khi check-in vé' });
    }
}

export async function checkinSeatBooking(req, res) {
    try {
        let targetSeatBookingId = req.params.seatBookingId || req.body?.seat_booking_id || req.body?.qr_data;
        let targetBookingId = req.body?.booking_id || null;

        if (typeof targetSeatBookingId === 'string' && targetSeatBookingId.trim().startsWith('{')) {
            try {
                const parsed = JSON.parse(targetSeatBookingId);
                targetSeatBookingId = parsed.seat_booking_id || parsed.seatBookingId || null;
                targetBookingId = parsed.booking_id || parsed.bookingId || targetBookingId;
            } catch {
                // Keep raw string
            }
        }

        if (!targetSeatBookingId && targetBookingId) {
            req.params.bookingId = targetBookingId;
            return checkinBooking(req, res);
        }

        if (!targetSeatBookingId) {
            return res.status(400).json({ success: false, message: 'Mã vé QR không hợp lệ' });
        }

        const sbRes = await db.query(
            `SELECT sb.id, sb.is_used, b.status as booking_status, m.title as movie_title,
                    st.row, st.number, s.start_time
             FROM seat_bookings sb
             JOIN bookings b ON sb.booking_id = b.id
             JOIN seats st ON sb.seat_id = st.id
             JOIN showtimes s ON sb.showtime_id = s.id
             JOIN movies m ON s.movie_id = m.id
             WHERE sb.id = $1`,
            [String(targetSeatBookingId).trim()]
        );

        if (sbRes.rows.length === 0) {
            // Also allow pasting full booking_id directly into check-in box!
            const asBooking = await db.query('SELECT id FROM bookings WHERE id = $1', [String(targetSeatBookingId).trim()]);
            if (asBooking.rows.length > 0) {
                req.params.bookingId = asBooking.rows[0].id;
                return checkinBooking(req, res);
            }
            return res.status(404).json({ success: false, message: 'Không tìm thấy vé' });
        }

        const ticket = sbRes.rows[0];
        if (ticket.booking_status !== 'CONFIRMED') {
            return res.status(400).json({ success: false, message: 'Vé chưa thanh toán' });
        }
        if (ticket.is_used) {
            return res.status(400).json({
                success: false,
                message: `Ghế ${ticket.row}${ticket.number} (${ticket.movie_title}) đã được check-in trước đó`,
            });
        }

        await db.query('UPDATE seat_bookings SET is_used = true WHERE id = $1', [ticket.id]);
        return res.json({
            success: true,
            message: `Check-in thành công ghế ${ticket.row}${ticket.number} - ${ticket.movie_title}`,
            data: {
                seatBookingId: ticket.id,
                movieTitle: ticket.movie_title,
                seat: `${ticket.row}${ticket.number}`,
                showtime: new Date(ticket.start_time).toLocaleString('vi-VN'),
            },
        });
    } catch (error) {
        console.error('Error checking in seat:', error);
        return res.status(500).json({ success: false, message: 'Lỗi check-in vé lẻ' });
    }
}

export async function getTickets(req, res) {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 10));
        const offset = (page - 1) * limit;
        const status = req.query.status || 'all';
        const movieFilter = req.query.movie || 'all';
        const search = (req.query.search || '').trim();
        const dateFilter = req.query.date || 'all';

        const conditions = ["b.status = 'CONFIRMED'"];
        const params = [];

        if (movieFilter && movieFilter !== 'all') {
            params.push(movieFilter);
            conditions.push(`m.id = $${params.length}`);
        }

        if (search) {
            params.push(`%${search}%`);
            conditions.push(`(b.id::text ILIKE $${params.length} OR m.title ILIKE $${params.length})`);
        }

        if (dateFilter === 'today') {
            conditions.push('DATE(s.start_time) = CURRENT_DATE');
        } else if (dateFilter === 'week') {
            conditions.push("s.start_time >= CURRENT_DATE - INTERVAL '7 days'");
        } else if (dateFilter === 'month') {
            conditions.push("s.start_time >= CURRENT_DATE - INTERVAL '30 days'");
        }

        let havingClause = '';
        if (status === 'used') {
            havingClause = 'HAVING bool_and(sb.is_used) = true';
        } else if (status === 'partial') {
            havingClause = 'HAVING bool_or(sb.is_used) = true AND bool_and(sb.is_used) = false';
        } else if (status === 'inactive') {
            havingClause = 'HAVING bool_and(sb.is_used) = false AND MAX(s.end_time) > NOW()';
        } else if (status === 'expired') {
            havingClause = 'HAVING bool_and(sb.is_used) = false AND MAX(s.end_time) <= NOW()';
        }

        const whereClause = `WHERE ${conditions.join(' AND ')}`;

        const countRes = await db.query(
            `SELECT COUNT(*) as total FROM (
                SELECT b.id
                FROM bookings b
                JOIN showtimes s ON b.showtime_id = s.id
                JOIN movies m ON s.movie_id = m.id
                LEFT JOIN seat_bookings sb ON sb.booking_id = b.id
                ${whereClause}
                GROUP BY b.id
                ${havingClause}
            ) sub`,
            params
        );
        const total = parseInt(countRes.rows[0].total) || 0;

        const dataRes = await db.query(
            `SELECT
                b.id as booking_id,
                b.user_id,
                b.total_amount,
                b.discount_amount,
                b.final_amount,
                b.promotion_code,
                p.title as promotion_title,
                b.status as booking_status,
                b.payment_method,
                b.created_at as booking_date,
                s.id as showtime_id,
                s.start_time,
                s.end_time,
                s.price as base_price,
                m.id as movie_id,
                m.title as movie_title,
                m.poster_url,
                m.duration_minutes,
                r.id as room_id,
                r.name as room_name,
                c.id as cinema_id,
                c.name as cinema_name,
                c.city as cinema_city,
                c.address as cinema_address,
                COUNT(sb.id) as total_seats,
                STRING_AGG(DISTINCT st.row || st.number::text, ', ' ORDER BY st.row || st.number::text) as seats,
                STRING_AGG(DISTINCT st.seat_type::text, ', ') as seat_types,
                ARRAY_AGG(
                    json_build_object(
                        'seatBookingId', sb.id,
                        'seatId', st.id,
                        'row', st.row,
                        'number', st.number,
                        'seatType', st.seat_type,
                        'price', sb.price,
                        'isUsed', sb.is_used,
                        'qrCodeUrl', sb.qr_code_url
                    )
                ) as seat_details,
                CASE
                    WHEN bool_and(sb.is_used) = true THEN 'used'
                    WHEN bool_or(sb.is_used) = true AND bool_and(sb.is_used) = false THEN 'partial'
                    WHEN MAX(s.end_time) <= NOW() THEN 'expired'
                    ELSE 'inactive'
                END as ticket_status,
                COUNT(CASE WHEN sb.is_used = true THEN 1 END) as used_seats,
                COUNT(CASE WHEN sb.is_used = false THEN 1 END) as unused_seats
            FROM bookings b
            JOIN showtimes s ON b.showtime_id = s.id
            JOIN movies m ON s.movie_id = m.id
            JOIN cinema_rooms r ON s.room_id = r.id
            JOIN cinemas c ON r.cinema_id = c.id
            LEFT JOIN seat_bookings sb ON sb.booking_id = b.id
            LEFT JOIN seats st ON sb.seat_id = st.id
            LEFT JOIN promotions p ON b.promotion_code = p.code
            ${whereClause}
            GROUP BY b.id, s.id, m.id, r.id, c.id, p.title
            ${havingClause}
            ORDER BY b.created_at DESC
            LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );

        const bookings = dataRes.rows.map((row) => ({
            bookingId: row.booking_id,
            userId: row.user_id,
            totalAmount: parseFloat(row.total_amount),
            discountAmount: parseFloat(row.discount_amount || 0),
            finalAmount: parseFloat(row.final_amount ?? row.total_amount),
            promotionCode: row.promotion_code,
            promotionTitle: row.promotion_title,
            bookingStatus: row.booking_status,
            paymentMethod: row.payment_method || 'ONLINE',
            bookingDate: row.booking_date,
            showtimeId: row.showtime_id,
            showtime: new Date(row.start_time).toLocaleString('vi-VN', {
                weekday: 'short',
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            }),
            showtimeRaw: row.start_time,
            endTime: row.end_time,
            basePrice: parseFloat(row.base_price),
            movieId: row.movie_id,
            movieTitle: row.movie_title,
            posterUrl: row.poster_url,
            durationMinutes: row.duration_minutes,
            cinemaId: row.cinema_id,
            cinemaName: row.cinema_name,
            cinemaCity: row.cinema_city,
            cinemaAddress: row.cinema_address,
            roomId: row.room_id,
            roomName: row.room_name,
            totalSeats: parseInt(row.total_seats) || 0,
            seats: row.seats || '',
            seatTypes: row.seat_types || '',
            seatDetails: row.seat_details || [],
            status: row.ticket_status,
            usedSeats: parseInt(row.used_seats) || 0,
            unusedSeats: parseInt(row.unused_seats) || 0,
        }));

        const moviesRes = await db.query(`
            SELECT DISTINCT m.id, m.title
            FROM movies m
            JOIN showtimes s ON m.id = s.movie_id
            JOIN bookings b ON b.showtime_id = s.id
            WHERE b.status = 'CONFIRMED'
            ORDER BY m.title
        `);

        return res.json({
            success: true,
            data: {
                bookings,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages: Math.ceil(total / limit),
                },
                movies: moviesRes.rows,
            },
        });
    } catch (error) {
        console.error('Error getting admin tickets:', error);
        return res.status(500).json({ success: false, message: 'Lỗi tải danh sách vé quản trị' });
    }
}
