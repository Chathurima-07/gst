# Sri Krishna Tex — Server Setup (One Time)

## 1. Secure the database (required)

Open **Supabase Dashboard** → **SQL Editor** → paste and run `supabase-setup.sql`.

This lets everyone **view** data but only **logged-in admin** can **change** it.

## 2. Create your admin account

1. Go to **Supabase Dashboard** → **Authentication** → **Users** → **Add user**
2. Email: `admin@srkrishnatex.com`
3. Password: choose your own (remember it)
4. Enable **Auto Confirm User**

## 3. Login in the app

| Field | Value |
|-------|--------|
| **Admin ID** | `admin` |
| **Password** | the password you set in step 2 |

Others can click **View Only** — they see live data but cannot edit.

## 4. Bill types

- **Tax Invoice** — GST bill, reduces stock
- **Quotation** — estimate only, stock unchanged

## 5. Real-time sync

Data saves to Supabase PostgreSQL. Phone, laptop, and website all update automatically within seconds.
