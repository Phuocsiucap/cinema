import { v4 as uuidv4 } from 'uuid';
import { db } from './database.js';

export async function evaluatePromotion(client, code, totalAmount, seatCount = 1, forUpdate = false) {
    const cleanCode = code.trim().toUpperCase();
    const lockClause = forUpdate ? ' FOR UPDATE' : '';
    const res = await client.query(
        `SELECT * FROM promotions WHERE UPPER(code) = $1 AND is_active = true${lockClause}`,
        [cleanCode]
    );
    if (res.rows.length === 0) {
        throw new Error('Mã giảm giá không tồn tại hoặc đã ngừng hoạt động');
    }

    const promo = res.rows[0];
    const now = new Date();

    if (promo.start_date && new Date(promo.start_date) > now) {
        throw new Error('Mã giảm giá chưa đến thời gian áp dụng');
    }
    if (promo.end_date && new Date(promo.end_date) < now) {
        throw new Error('Mã giảm giá đã hết hạn');
    }
    if (promo.usage_limit && Number(promo.used_count) >= Number(promo.usage_limit)) {
        throw new Error('Mã giảm giá đã hết lượt sử dụng');
    }
    if (promo.min_purchase && totalAmount < Number(promo.min_purchase)) {
        throw new Error(`Đơn tối thiểu ${Number(promo.min_purchase).toLocaleString('vi-VN')}đ để dùng mã này`);
    }
    if (promo.min_tickets && seatCount < Number(promo.min_tickets)) {
        throw new Error(`Cần đặt tối thiểu ${promo.min_tickets} vé để dùng mã này`);
    }

    let discountAmount = 0;
    const val = Number(promo.discount_value);
    if (promo.discount_type === 'PERCENTAGE') {
        discountAmount = (totalAmount * val) / 100;
        if (promo.max_discount) {
            discountAmount = Math.min(discountAmount, Number(promo.max_discount));
        }
    } else {
        discountAmount = val;
    }

    discountAmount = Math.min(discountAmount, totalAmount);
    return {
        promotion: promo,
        discountAmount,
        finalAmount: Math.max(0, totalAmount - discountAmount),
    };
}

export const getPromotions = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
        const offset = (page - 1) * limit;
        const search = (req.query.search || '').trim();
        const isActive = req.query.is_active;

        const conditions = [];
        const params = [];

        if (search) {
            params.push(`%${search}%`);
            conditions.push(`(title ILIKE $${params.length} OR code ILIKE $${params.length})`);
        }
        if (isActive !== undefined && isActive !== '') {
            params.push(isActive === 'true');
            conditions.push(`is_active = $${params.length}`);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        const countRes = await db.query(`SELECT COUNT(*) FROM promotions ${whereClause}`, params);
        const total = parseInt(countRes.rows[0].count) || 0;

        const dataRes = await db.query(
            `SELECT * FROM promotions ${whereClause} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
            [...params, limit, offset]
        );

        res.json({
            promotions: dataRes.rows,
            total,
            page,
            limit,
            total_pages: Math.ceil(total / limit),
        });
    } catch (error) {
        console.error('Error getting promotions:', error);
        res.status(500).json({ error: 'Không thể tải danh sách khuyến mãi' });
    }
};

export const getActivePromotions = async (_req, res) => {
    try {
        const result = await db.query(`
            SELECT * FROM promotions
            WHERE is_active = true
              AND (start_date IS NULL OR start_date <= NOW())
              AND (end_date IS NULL OR end_date >= NOW())
              AND (usage_limit IS NULL OR used_count < usage_limit)
            ORDER BY created_at DESC
        `);
        res.json(result.rows);
    } catch (error) {
        console.error('Error getting active promotions:', error);
        res.status(500).json({ error: 'Không thể tải khuyến mãi đang áp dụng' });
    }
};

export const getPromotion = async (req, res) => {
    try {
        const result = await db.query('SELECT * FROM promotions WHERE id::text = $1', [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Promotion not found' });
        }
        res.json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ error: 'Failed to get promotion' });
    }
};

export const createPromotion = async (req, res) => {
    try {
        const {
            title,
            description = '',
            code,
            discount_type = 'PERCENTAGE',
            discount_value,
            min_purchase = null,
            max_discount = null,
            usage_limit = null,
            start_date = null,
            end_date = null,
            banner_url = null,
            is_active = true,
            min_tickets = 1,
        } = req.body;

        if (!title || !code || discount_value === undefined) {
            return res.status(400).json({ error: 'Vui lòng nhập tên, mã code và giá trị giảm' });
        }

        const normalizedCode = code.trim().toUpperCase();
        const exists = await db.query('SELECT id FROM promotions WHERE UPPER(code) = $1', [normalizedCode]);
        if (exists.rows.length > 0) {
            return res.status(400).json({ error: 'Mã giảm giá này đã tồn tại' });
        }

        const id = uuidv4();
        const result = await db.query(
            `INSERT INTO promotions (
                id, title, description, code, discount_type, discount_value,
                min_purchase, max_discount, usage_limit, start_date, end_date,
                banner_url, is_active, min_tickets, used_count, created_at, updated_at
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,0,NOW(),NOW())
            RETURNING *`,
            [
                id,
                title.trim(),
                description,
                normalizedCode,
                discount_type,
                discount_value,
                min_purchase || null,
                max_discount || null,
                usage_limit || null,
                start_date || null,
                end_date || null,
                banner_url || null,
                is_active,
                min_tickets || 1,
            ]
        );

        res.status(201).json(result.rows[0]);
    } catch (error) {
        console.error('Error creating promotion:', error);
        res.status(500).json({ error: 'Không thể tạo mã khuyến mãi' });
    }
};

export const updatePromotion = async (req, res) => {
    try {
        const { id } = req.params;
        const {
            title,
            description,
            code,
            discount_type,
            discount_value,
            min_purchase,
            max_discount,
            usage_limit,
            start_date,
            end_date,
            banner_url,
            is_active,
            min_tickets,
        } = req.body;

        const normalizedCode = code ? code.trim().toUpperCase() : null;
        if (normalizedCode) {
            const dup = await db.query(
                'SELECT id FROM promotions WHERE UPPER(code) = $1 AND id::text != $2',
                [normalizedCode, id]
            );
            if (dup.rows.length > 0) {
                return res.status(400).json({ error: 'Mã giảm giá đã tồn tại' });
            }
        }

        const result = await db.query(
            `UPDATE promotions SET
                title = COALESCE($1, title),
                description = COALESCE($2, description),
                code = COALESCE($3, code),
                discount_type = COALESCE($4, discount_type),
                discount_value = COALESCE($5, discount_value),
                min_purchase = $6,
                max_discount = $7,
                usage_limit = $8,
                start_date = COALESCE($9, start_date),
                end_date = COALESCE($10, end_date),
                banner_url = COALESCE($11, banner_url),
                is_active = COALESCE($12, is_active),
                min_tickets = COALESCE($13, min_tickets),
                updated_at = NOW()
            WHERE id::text = $14
            RETURNING *`,
            [
                title ?? null,
                description ?? null,
                normalizedCode,
                discount_type ?? null,
                discount_value ?? null,
                min_purchase ?? null,
                max_discount ?? null,
                usage_limit ?? null,
                start_date || null,
                end_date || null,
                banner_url ?? null,
                is_active ?? null,
                min_tickets ?? null,
                id,
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Promotion not found' });
        }
        res.json(result.rows[0]);
    } catch (error) {
        console.error('Error updating promotion:', error);
        res.status(500).json({ error: 'Không thể cập nhật khuyến mãi' });
    }
};

export const deletePromotion = async (req, res) => {
    try {
        const result = await db.query('DELETE FROM promotions WHERE id::text = $1 RETURNING id', [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Promotion not found' });
        }
        res.json({ message: 'Promotion deleted successfully', id: result.rows[0].id });
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete promotion' });
    }
};

export const validatePromotionCode = async (req, res) => {
    try {
        const { code, total_amount = 0, seat_count = 1 } = req.body;
        if (!code) {
            return res.status(400).json({ error: 'Vui lòng nhập mã giảm giá' });
        }

        const evalResult = await evaluatePromotion(db, code, Number(total_amount), Number(seat_count));
        const { promotion, discountAmount, finalAmount } = evalResult;

        res.json({
            valid: true,
            promotion: {
                id: promotion.id,
                title: promotion.title,
                code: promotion.code,
                discount_type: promotion.discount_type,
                discount_value: Number(promotion.discount_value),
            },
            discount_amount: discountAmount,
            final_amount: finalAmount,
        });
    } catch (error) {
        res.status(400).json({ error: error.message || 'Mã giảm giá không hợp lệ' });
    }
};
