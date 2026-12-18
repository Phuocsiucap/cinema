import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;

const isSSL =
    process.env.DATABASE_URL?.includes('sslmode=require') ||
    process.env.DATABASE_URL?.includes('neon.tech');

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: isSSL ? { rejectUnauthorized: false } : false,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
    console.error('Unexpected PostgreSQL idle client error:', err.message);
});

export async function initBookingTables() {
    try {
        await pool.query(`
            CREATE TABLE IF NOT EXISTS promotions (
                id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid()::text,
                title VARCHAR(200) NOT NULL,
                description TEXT,
                code VARCHAR(50) UNIQUE NOT NULL,
                discount_type VARCHAR(20) NOT NULL DEFAULT 'PERCENTAGE',
                discount_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
                min_purchase NUMERIC(12, 2),
                max_discount NUMERIC(12, 2),
                usage_limit INTEGER,
                used_count INTEGER NOT NULL DEFAULT 0,
                start_date TIMESTAMP,
                end_date TIMESTAMP,
                banner_url VARCHAR(500),
                is_active BOOLEAN NOT NULL DEFAULT true,
                applicable_to VARCHAR(50) DEFAULT 'ALL',
                applicable_items JSONB DEFAULT '[]'::jsonb,
                min_tickets INTEGER DEFAULT 1,
                created_at TIMESTAMP DEFAULT NOW(),
                updated_at TIMESTAMP DEFAULT NOW()
            );
        `);
        await pool.query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS discount_amount DOUBLE PRECISION DEFAULT 0;`).catch(() => {});
        await pool.query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS promotion_code VARCHAR(50);`).catch(() => {});
    } catch (err) {
        console.warn('Schema init warning:', err.message);
    }
}

export const db = {
    query: (text, params) => pool.query(text, params),
    getClient: () => pool.connect(),
    pool,
};

export default db;
