-- =========================================================================
-- ECOSTUDY 2.0 - SUPABASE DATABASE SCHEMA
-- Chạy đoạn mã SQL này trong Supabase Dashboard -> SQL Editor -> Run
-- =========================================================================

-- 1. BẢNG TÀI KHOẢN HỌC SINH (PROFILES)
CREATE TABLE IF NOT EXISTS public.profiles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone TEXT,
    password TEXT NOT NULL,
    grade TEXT DEFAULT 'Lớp 12',
    school TEXT DEFAULT 'THPT',
    target_exam TEXT DEFAULT 'Tốt nghiệp THPT',
    role TEXT DEFAULT 'student',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. BẢNG NHIỆM VỤ HỌC TẬP (TASKS)
CREATE TABLE IF NOT EXISTS public.tasks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    subject TEXT NOT NULL,
    deadline DATE NOT NULL,
    deadline_type TEXT DEFAULT 'soft', -- 'hard' | 'soft'
    importance INT DEFAULT 7,          -- 1 - 10
    difficulty_workload INT DEFAULT 6, -- 1 - 10
    deadline_proximity INT DEFAULT 6,
    loss_consequence INT DEFAULT 6,
    prerequisite_requirement INT DEFAULT 6,
    estimated_minutes INT DEFAULT 45,
    actual_minutes INT,
    status TEXT DEFAULT 'not_started', -- 'not_started' | 'scheduled' | 'in_progress' | 'completed' | 'overdue'
    subtasks JSONB DEFAULT '[]'::jsonb,
    knowledge_gaps JSONB DEFAULT '[]'::jsonb,
    reschedule_count INT DEFAULT 0,
    time_slot TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. BẢNG THỜI KHÓA BIỂU (TIMETABLE)
CREATE TABLE IF NOT EXISTS public.timetable (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    day_of_week INT NOT NULL, -- 2: Thứ 2, ..., 8: Chủ Nhật
    start_time TEXT NOT NULL, -- '07:00'
    end_time TEXT NOT NULL,   -- '11:30'
    subject TEXT NOT NULL,
    room TEXT,
    is_fixed BOOLEAN DEFAULT FALSE,
    linked_task_id TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. BẢNG CHECK-IN ĐẦU NGÀY (CHECK_INS)
CREATE TABLE IF NOT EXISTS public.check_ins (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    sleep_hours NUMERIC DEFAULT 7,
    alertness INT DEFAULT 7,
    stress_level INT DEFAULT 3,
    available_minutes INT DEFAULT 180,
    user_notes TEXT,
    completed_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT unique_user_date UNIQUE(user_id, date)
);

-- 5. BẢNG CÀI ĐẶT & THIẾT LẬP (USER_SETTINGS)
CREATE TABLE IF NOT EXISTS public.user_settings (
    user_id TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
    theme TEXT DEFAULT 'light',
    current_mode TEXT DEFAULT 'normal',
    sleep_start TEXT DEFAULT '23:00',
    sleep_end TEXT DEFAULT '06:30',
    break_interval_minutes INT DEFAULT 45,
    break_duration_minutes INT DEFAULT 10,
    enable_smart_rest BOOLEAN DEFAULT TRUE,
    study_continuous_minutes INT DEFAULT 0,
    notify_in_app BOOLEAN DEFAULT TRUE,
    notify_email BOOLEAN DEFAULT TRUE,
    notify_sms BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- BẬT ROW LEVEL SECURITY (RLS) VÀ TẠO CHÍNH SÁCH TRUY CẬP CƠ BẢN
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timetable ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.check_ins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read/write for profiles" ON public.profiles;
CREATE POLICY "Allow public read/write for profiles" ON public.profiles FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read/write for tasks" ON public.tasks;
CREATE POLICY "Allow public read/write for tasks" ON public.tasks FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read/write for timetable" ON public.timetable;
CREATE POLICY "Allow public read/write for timetable" ON public.timetable FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read/write for check_ins" ON public.check_ins;
CREATE POLICY "Allow public read/write for check_ins" ON public.check_ins FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read/write for user_settings" ON public.user_settings;
CREATE POLICY "Allow public read/write for user_settings" ON public.user_settings FOR ALL USING (true) WITH CHECK (true);

-- CẤP QUYỀN TRUY CẬP CHO ANON VÀ AUTHENTICATED ROLES
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated;
