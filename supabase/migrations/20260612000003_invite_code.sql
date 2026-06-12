-- Инвайт-коды для приглашения бригадиров на объект
ALTER TABLE objects ADD COLUMN invite_code UUID DEFAULT gen_random_uuid() UNIQUE NOT NULL;
