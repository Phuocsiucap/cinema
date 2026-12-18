import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { initBookingTables } from './database.js';
import {
    cancelBooking,
    checkinBooking,
    checkinSeatBooking,
    confirmBooking,
    createBooking,
    getBookedSeats,
    getBooking,
    getTickets,
    getUserBookings,
    lockSeat,
    unlockSeat,
} from './booking.controller.js';
import {
    createPromotion,
    deletePromotion,
    getActivePromotions,
    getPromotion,
    getPromotions,
    updatePromotion,
    validatePromotionCode,
} from './promotion.controller.js';

dotenv.config();

const app = express();
app.use(
    cors({
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'x-user-id'],
    })
);
app.use(express.json());

app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'seatbooking-service' });
});

// Seat availability helpers
app.post('/lock-seat', lockSeat);
app.post('/unlock-seat', unlockSeat);

// Promotion routes
app.get('/promotions/active', getActivePromotions);
app.post('/promotions/validate', validatePromotionCode);
app.get('/promotions', getPromotions);
app.post('/promotions', createPromotion);
app.get('/promotions/:id', getPromotion);
app.put('/promotions/:id', updatePromotion);
app.delete('/promotions/:id', deletePromotion);

// Admin ticket & check-in routes
app.get('/tickets', getTickets);
app.post('/seats/checkin', checkinSeatBooking);
app.post('/seats/:seatBookingId/checkin', checkinSeatBooking);
app.post('/:bookingId/checkin', checkinBooking);

// Customer booking routes
app.get('/showtimes/:showtimeId/booked-seats', getBookedSeats);
app.post('/', createBooking);
app.get('/', getUserBookings);
app.post('/:bookingId/confirm', confirmBooking);
app.post('/:bookingId/cancel', cancelBooking);
app.get('/:bookingId', getBooking);

const PORT = process.env.PORT || 8004;

initBookingTables().finally(() => {
    app.listen(PORT, () => {
        console.log(`Seat Booking Service running on port ${PORT}`);
    });
});
