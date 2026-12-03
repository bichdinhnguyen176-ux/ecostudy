/**
 * ECOSTUDY CENTRAL STATE STORE
 * Manages multi-user authentication, cloud Supabase persistence, data isolation,
 * reactive state subscriptions, two-way sync between tasks and timetable,
 * global persistent countdown timer, and settings.
 */

import { getSupabase } from './supabaseClient.js';

const ACCOUNTS_STORAGE_KEY = "ECOSTUDY_ACCOUNTS_V2";
const SESSION_KEY = "ECOSTUDY_CURRENT_USER_V2";
const DATA_PREFIX = "ECOSTUDY_USER_DATA_V2_";
const TIMER_KEY = "ECOSTUDY_GLOBAL_TIMER_V2";

const getDefaultInitialTasks = () => [];
const getDefaultInitialTimetable = () => [];
const getDefaultInitialNotifications = () => [
  {
    id: `notif-${Date.now()}`,
    type: "system",
    title: "Chào mừng đến với EcoStudy!",
    message: "Hãy bắt đầu bằng việc thêm bài tập và thời khóa biểu của bạn để AI hỗ trợ sắp xếp lịch học tối ưu.",
    time: "Vừa xong",
    read: false,
    priority: "high"
  }
];

class StateStore {
  constructor() {
    this.listeners = [];
    this.cleanupTestAccount();
    this.accounts = this.loadAccounts();
    this.currentUser = this.loadCurrentSession();
    this.userData = this.currentUser ? this.loadUserData(this.currentUser.id) : null;
    this.globalTimer = this.loadGlobalTimer();

    // Apply saved theme to <html> tag immediately
    this.applyThemeToDOM();

    // If logged in, fetch newest data from Supabase in background
    if (this.currentUser) {
      this.loadFromSupabase(this.currentUser.id).catch(err => {
        console.warn("Background loadFromSupabase error:", err);
      });
    }
  }

  cleanupTestAccount() {
    try {
      localStorage.removeItem("ECOSTUDY_USER_DATA_student-minhkhoa");
      const currentSession = localStorage.getItem(SESSION_KEY);
      if (currentSession === "student-minhkhoa") {
        localStorage.removeItem(SESSION_KEY);
      }
      const rawAccounts = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
      if (rawAccounts) {
        let list = JSON.parse(rawAccounts);
        list = list.filter(a => a.id !== "student-minhkhoa" && a.email !== "minhkhoa@ecostudy.edu.vn");
        localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(list));
      }
    } catch (e) { }
  }

  // ---------------- AUTHENTICATION & MULTI-USER ----------------
  loadAccounts() {
    try {
      const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
      if (raw) {
        let list = JSON.parse(raw);
        list = list.filter(a => a.id !== "student-minhkhoa" && a.email !== "minhkhoa@ecostudy.edu.vn");
        return list;
      }
    } catch (e) {
      console.warn("Could not load accounts list", e);
    }
    return [];
  }

  saveAccounts() {
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(this.accounts));
    } catch (e) {
      console.error("Failed to save accounts", e);
    }
  }

  loadCurrentSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        if (raw === "student-minhkhoa") {
          localStorage.removeItem(SESSION_KEY);
          return null;
        }
        const found = this.accounts.find(a => a.id === raw);
        if (found) return found;
      }
    } catch (e) { }
    return null;
  }

  saveCurrentSession(userId) {
    try {
      if (userId) {
        localStorage.setItem(SESSION_KEY, userId);
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch (e) { }
  }

  async login(identifier, password) {
    const cleanId = (identifier || '').trim().toLowerCase();
    let account = this.accounts.find(a =>
      a.email.toLowerCase() === cleanId && a.password === password
    );

    // Multi-device cloud login via Supabase
    try {
      const supabase = getSupabase();
      if (supabase) {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('email', cleanId)
          .maybeSingle();

        if (data) {
          if (data.password !== password) {
            throw new Error("Mật khẩu không chính xác.");
          }
          if (!account) {
            account = {
              id: data.id,
              name: data.name,
              email: data.email,
              phone: data.phone || "",
              password: data.password,
              grade: data.grade || "Lớp 10",
              school: data.school || "",
              targetExam: data.target_exam || "Tốt nghiệp THPT",
              role: data.role || (data.email?.toLowerCase() === 'bichdinhnguyen176@gmail.com' ? 'admin' : 'student'),
              createdAt: data.created_at || new Date().toISOString()
            };
            this.accounts.push(account);
            this.saveAccounts();
          } else {
            account.password = data.password;
            account.name = data.name;
            account.role = data.role || (data.email?.toLowerCase() === 'bichdinhnguyen176@gmail.com' ? 'admin' : 'student');
            this.saveAccounts();
          }
        }
      }
    } catch (err) {
      if (err.message === "Mật khẩu không chính xác.") throw err;
      console.warn("Supabase lookup check error:", err);
    }

    if (!account || account.password !== password) {
      throw new Error("Email hoặc mật khẩu không chính xác.");
    }

    if (cleanId === 'bichdinhnguyen176@gmail.com') {
      account.role = 'admin';
    }

    this.currentUser = account;
    this.saveCurrentSession(account.id);
    this.userData = this.loadUserData(account.id);

    // Load user data from Supabase
    await this.loadFromSupabase(account.id);

    this.applyThemeToDOM();
    this.notify();
    return account;
  }

  async register({ name, email, password, grade }) {
    const cleanEmail = (email || '').trim().toLowerCase();

    if (!name || name.trim().length < 2) throw new Error("Vui lòng nhập họ và tên hợp lệ.");
    if (!cleanEmail) throw new Error("Vui lòng cung cấp địa chỉ email hợp lệ.");
    if (!password || password.length < 8) throw new Error("Mật khẩu bắt buộc phải từ 8 ký tự/chữ số trở lên để đảm bảo an toàn.");

    // Check local accounts
    if (this.accounts.some(a => a.email.toLowerCase() === cleanEmail)) {
      throw new Error("Email này đã được đăng ký tài khoản.");
    }

    const isAdmin = cleanEmail === 'bichdinhnguyen176@gmail.com';

    const newAccount = {
      id: `student-${Date.now()}`,
      name: name.trim(),
      email: cleanEmail,
      phone: "",
      password,
      grade: grade || "Lớp 10",
      school: "",
      targetExam: "Tốt nghiệp THPT",
      role: isAdmin ? "admin" : "student",
      createdAt: new Date().toISOString()
    };

    // Check remote Supabase to prevent duplicate
    const supabase = getSupabase();
    if (supabase) {
      try {
        const { data: existing } = await supabase
          .from('profiles')
          .select('id')
          .eq('email', cleanEmail)
          .maybeSingle();
        if (existing) {
          throw new Error("Email này đã được đăng ký trên hệ thống đám mây. Vui lòng đăng nhập.");
        }

        // Upsert to Supabase
        await supabase.from('profiles').upsert({
          id: newAccount.id,
          name: newAccount.name,
          email: newAccount.email,
          phone: "",
          password: newAccount.password,
          grade: newAccount.grade,
          school: newAccount.school,
          target_exam: newAccount.targetExam,
          role: newAccount.role
        });
      } catch (e) {
        if (e.message && e.message.includes("đã được đăng ký")) throw e;
        console.warn("Supabase register cloud sync error:", e);
      }
    }

    this.accounts.push(newAccount);
    this.saveAccounts();

    // Log in with new account
    this.currentUser = newAccount;
    this.saveCurrentSession(newAccount.id);
    this.userData = this.createDefaultUserData(newAccount.id);
    this.saveUserData();
    this.applyThemeToDOM();
    this.notify();
    return newAccount;
  }

  logout() {
    const prevUserId = this.currentUser?.id;
    if (prevUserId) {
      try {
        localStorage.removeItem(this.getUserDataKey(prevUserId));
      } catch (e) { }
    }
    this.saveCurrentSession(null);
    this.currentUser = null;
    this.userData = null;
    this.notify();
  }

  resetPassword(identifier, newPassword) {
    const cleanId = (identifier || '').trim().toLowerCase();
    const account = this.accounts.find(a => a.email.toLowerCase() === cleanId);
    if (!account) {
      throw new Error("Không tìm thấy tài khoản tương ứng với email đã nhập.");
    }
    account.password = newPassword || "12345678";
    this.saveAccounts();

    const supabase = getSupabase();
    if (supabase) {
      supabase.from('profiles').update({ password: account.password }).eq('id', account.id).then();
    }
    return true;
  }

  // ---------------- USER DATA ISOLATION ----------------
  getUserDataKey(userId) {
    return `${DATA_PREFIX}${userId || 'default'}`;
  }

  createDefaultUserData(userId) {
    return {
      userId,
      currentMode: "normal", // 'normal' | 'low_energy'
      theme: "light", // 'light' | 'dark'
      themeColor: "#10b981", // '#10b981' | '#0284c7' | '#8b5cf6' | '#f97316'
      fontSize: "medium", // 'small' (14px) | 'medium' (16px) | 'large' (18px)
      avatarUrl: "",
      studyContinuousMinutes: 0,
      settings: {
        sleepStart: "23:00",
        sleepEnd: "06:30",
        breakIntervalMinutes: 45,
        breakDurationMinutes: 10,
        enableSmartRest: true,
        // Gmail notification only (SMS and Telegram removed)
        notifyEmail: true,
        targetEmail: this.currentUser?.email || "",
        reminderMilestone: "1_day", // '1_day' (24h) | '1_hour' | '30_min'
        notifySound: true,
        // Privacy & Data
        hideStudyProgress: false,
        allowAiHistory: true
      },
      tasks: [],
      timetable: [],
      notifications: getDefaultInitialNotifications(),
      todayCheckIn: null,
      weeklyStats: {
        completionRate: 0,
        onTimeRate: 0,
        totalStudyMinutes: 0,
        totalBreakMinutes: 0,
        rescheduledCount: 0,
        sleepAverageHours: 0,
        subjectBreakdown: {}
      }
    };
  }

  cleanupOldCompletedTasks(parsed) {
    if (!parsed || !parsed.tasks) return;
    const now = Date.now();
    const ONE_DAY = 24 * 60 * 60 * 1000;
    parsed.tasks = parsed.tasks.filter(t => {
      if (t.status === 'completed' && t.completedAt) {
        const completedTime = new Date(t.completedAt).getTime();
        if (now - completedTime > ONE_DAY) {
          return false;
        }
      }
      return true;
    });
  }

  loadUserData(userId) {
    if (!userId) return null;
    const key = this.getUserDataKey(userId);
    try {
      const stored = localStorage.getItem(key);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (!parsed.tasks) parsed.tasks = [];
        if (!parsed.timetable) parsed.timetable = [];
        if (!parsed.notifications) parsed.notifications = [];
        if (!parsed.theme) parsed.theme = "light";
        if (!parsed.themeColor) parsed.themeColor = "#10b981";
        if (!parsed.fontSize) parsed.fontSize = "medium";
        if (!parsed.settings) parsed.settings = {};
        if (!parsed.settings.targetEmail && this.currentUser?.email) {
          parsed.settings.targetEmail = this.currentUser.email;
        }

        this.cleanupOldCompletedTasks(parsed);
        this.deduplicateUserData(parsed);

        // Clean obsolete mock templates
        if (parsed.tasks && parsed.tasks.some(t => t.id === "task-1" && t.title?.includes("Tích phân"))) {
          parsed.tasks = [];
          parsed.timetable = [];
          parsed.todayCheckIn = null;
        }

        return parsed;
      }
    } catch (e) {
      console.warn("Could not read user data, initializing default.", e);
    }
    const defData = this.createDefaultUserData(userId);
    try {
      localStorage.setItem(key, JSON.stringify(defData));
    } catch (e) { }
    return defData;
  }

  saveUserData() {
    if (!this.currentUser || !this.userData) return;
    const key = this.getUserDataKey(this.currentUser.id);
    try {
      localStorage.setItem(key, JSON.stringify(this.userData));
    } catch (e) {
      console.error("Failed to save user data to localStorage", e);
    }
    this.notify();
    this.syncToSupabase();
  }

  deduplicateUserData(targetData = this.userData) {
    if (!targetData) return 0;
    let removed = 0;

    if (Array.isArray(targetData.timetable)) {
      const seenSlots = new Set();
      const uniqueTimetable = [];
      for (const s of targetData.timetable) {
        // Chỉ khử các bản sao y hệt 100% (trùng cả thứ, buổi, tiết/khung giờ, giờ, tên môn, loại lịch)
        // Không xóa tiết kép (khác tiết/giờ) hay nhiều môn khác nhau
        const key = [
          Number(s.dayOfWeek) || 2,
          (s.session || '').trim(),
          (s.khungGio || '').trim(),
          (s.startTime || '').trim(),
          (s.endTime || '').trim(),
          (s.subject || '').trim().toLowerCase(),
          (s.scheduleType || '').trim(),
          s.isFixed ? '1' : '0'
        ].join('|');
        if (seenSlots.has(key)) {
          removed++;
          continue;
        }
        seenSlots.add(key);
        uniqueTimetable.push(s);
      }
      targetData.timetable = uniqueTimetable;
    }

    if (Array.isArray(targetData.tasks)) {
      const seenTasks = new Set();
      const uniqueTasks = [];
      for (const t of targetData.tasks) {
        const key = [
          (t.title || '').trim().toLowerCase(),
          (t.deadline || '').trim(),
          (t.timeSlot || '').trim()
        ].join('|');
        if (seenTasks.has(key)) {
          removed++;
          continue;
        }
        seenTasks.add(key);
        uniqueTasks.push(t);
      }
      targetData.tasks = uniqueTasks;
    }

    if (targetData === this.userData && removed > 0) {
      this.saveUserData();
    }
    return removed;
  }

  async loadFromSupabase(userId) {
    try {
      const supabase = getSupabase();
      if (!supabase || !userId || !this.userData) return;

      // 1. Fetch user_settings
      const { data: settingsData } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (settingsData && this.userData) {
        if (settingsData.theme) this.userData.theme = settingsData.theme;
        if (settingsData.current_mode) this.userData.currentMode = settingsData.current_mode;
        if (!this.userData.settings) this.userData.settings = {};
        this.userData.settings.sleepStart = settingsData.sleep_start || this.userData.settings.sleepStart;
        this.userData.settings.sleepEnd = settingsData.sleep_end || this.userData.settings.sleepEnd;
        this.userData.settings.breakIntervalMinutes = settingsData.break_interval_minutes ?? this.userData.settings.breakIntervalMinutes;
        this.userData.settings.breakDurationMinutes = settingsData.break_duration_minutes ?? this.userData.settings.breakDurationMinutes;
        this.userData.settings.enableSmartRest = settingsData.enable_smart_rest ?? this.userData.settings.enableSmartRest;
        this.userData.settings.notifyEmail = settingsData.notify_email ?? this.userData.settings.notifyEmail;
      }

      // 2. Fetch tasks (Supabase is single source of truth)
      const { data: remoteTasks, error: tasksErr } = await supabase
        .from('tasks')
        .select('*')
        .eq('user_id', userId);

      if (!tasksErr && Array.isArray(remoteTasks)) {
        this.userData.tasks = remoteTasks.map(t => ({
          id: t.id,
          title: t.title,
          subject: t.subject || 'Khác',
          deadline: t.deadline,
          deadlineType: t.deadline_type || 'soft',
          importance: Number(t.importance) || 7,
          difficultyWorkload: Number(t.difficulty_workload) || 6,
          estimatedMinutes: Number(t.estimated_minutes) > 0 ? Number(t.estimated_minutes) : null,
          status: t.status || 'not_started',
          timeSlot: t.time_slot || '',
          notes: t.notes || '',
          completionEvaluation: t.notes?.startsWith('eval:') ? t.notes.replace('eval:', '') : null,
          completedAt: t.status === 'completed' ? (t.created_at || new Date().toISOString()) : null,
          linkedActivityId: t.notes?.includes('link:') ? t.notes.split('link:')[1]?.split(';')[0] : null
        }));
      }

      // 3. Fetch check_ins
      const { data: remoteCheckIns } = await supabase
        .from('check_ins')
        .select('*')
        .eq('user_id', userId)
        .order('completed_at', { ascending: false })
        .limit(1);

      if (remoteCheckIns && remoteCheckIns.length > 0) {
        const todayStr = new Date().toISOString().split('T')[0];
        const latest = remoteCheckIns[0];
        if (latest.date === todayStr) {
          this.userData.todayCheckIn = {
            date: latest.date,
            sleepHours: Number(latest.sleep_hours) || 7,
            alertness: Number(latest.alertness) || 7,
            stressLevel: Number(latest.stress_level) || 3,
            availableMinutes: Number(latest.available_minutes) || 180,
            userNotes: latest.user_notes || ''
          };
        }
      }

      // 4. Fetch timetable (Supabase is single source of truth, never inject 07:30-11:30 defaults)
      const { data: remoteTimetable, error: ttErr } = await supabase
        .from('timetable')
        .select('*')
        .eq('user_id', userId);

      if (!ttErr && Array.isArray(remoteTimetable)) {
        const mapped = remoteTimetable.map(item => {
          let meta = {};
          let cleanNotes = item.notes || "";
          if (cleanNotes.startsWith('__meta__:')) {
            try {
              meta = JSON.parse(cleanNotes.slice(9));
              cleanNotes = meta.notes || "";
            } catch (e) { }
          }
          return {
            id: item.id,
            dayOfWeek: Number(item.day_of_week) || 2,
            startTime: item.start_time || "",
            endTime: item.end_time || "",
            subject: item.subject || "Môn học",
            room: item.room || "",
            isFixed: !!item.is_fixed,
            session: meta.session || null,
            periodStart: meta.periodStart ?? null,
            periodEnd: meta.periodEnd ?? null,
            khungGio: meta.khungGio || "",
            scheduleType: meta.scheduleType || null,
            linkedTaskId: item.linked_task_id || null,
            notes: cleanNotes
          };
        });

        // Dọn dẹp các bản sao y hệt bị nhân bản trong Supabase trước đây
        const seen = new Set();
        const duplicateRemoteIds = [];
        const cleanTimetable = [];
        for (const s of mapped) {
          const key = [
            Number(s.dayOfWeek) || 2,
            (s.session || '').trim(),
            (s.khungGio || '').trim(),
            (s.startTime || '').trim(),
            (s.endTime || '').trim(),
            (s.subject || '').trim().toLowerCase(),
            (s.scheduleType || '').trim(),
            s.isFixed ? '1' : '0'
          ].join('|');
          if (seen.has(key)) {
            duplicateRemoteIds.push(s.id);
          } else {
            seen.add(key);
            cleanTimetable.push(s);
          }
        }
        this.userData.timetable = cleanTimetable;

        if (duplicateRemoteIds.length > 0) {
          for (const dupId of duplicateRemoteIds) {
            await supabase.from('timetable').delete().eq('id', dupId).eq('user_id', userId);
          }
        }
      }

      this.deduplicateUserData(this.userData);

      const key = this.getUserDataKey(userId);
      localStorage.setItem(key, JSON.stringify(this.userData));
      this.applyThemeToDOM();
      this.notify();
    } catch (err) {
      console.warn("Could not load user data from Supabase:", err);
    }
  }

  async syncToSupabase() {
    try {
      const supabase = getSupabase();
      if (!supabase || !this.currentUser || !this.userData) return;

      // Sync user profile
      await supabase.from('profiles').upsert({
        id: this.currentUser.id,
        name: this.currentUser.name,
        email: this.currentUser.email,
        phone: this.currentUser.phone || "",
        password: this.currentUser.password,
        grade: this.currentUser.grade,
        school: this.currentUser.school,
        target_exam: this.currentUser.targetExam,
        role: this.currentUser.role || 'student'
      });

      // Sync settings
      await supabase.from('user_settings').upsert({
        user_id: this.currentUser.id,
        theme: this.userData.theme || 'light',
        current_mode: this.userData.currentMode || 'normal',
        sleep_start: this.userData.settings?.sleepStart || '23:00',
        sleep_end: this.userData.settings?.sleepEnd || '06:30',
        break_interval_minutes: this.userData.settings?.breakIntervalMinutes || 45,
        break_duration_minutes: this.userData.settings?.breakDurationMinutes || 10,
        enable_smart_rest: this.userData.settings?.enableSmartRest ?? true,
        study_continuous_minutes: this.userData.studyContinuousMinutes || 0,
        notify_in_app: true,
        notify_email: this.userData.settings?.notifyEmail ?? true,
        notify_sms: false
      });

      // Sync today check-in
      if (this.userData.todayCheckIn) {
        await supabase.from('check_ins').upsert({
          id: `${this.currentUser.id}_${this.userData.todayCheckIn.date}`,
          user_id: this.currentUser.id,
          date: this.userData.todayCheckIn.date,
          sleep_hours: this.userData.todayCheckIn.sleepHours,
          alertness: this.userData.todayCheckIn.alertness,
          stress_level: this.userData.todayCheckIn.stressLevel || 3,
          available_minutes: this.userData.todayCheckIn.availableMinutes,
          user_notes: this.userData.todayCheckIn.userNotes || ''
        });
      }

      // Sync tasks
      if (this.userData.tasks && this.userData.tasks.length > 0) {
        for (const t of this.userData.tasks) {
          const notesMeta = `${t.completionEvaluation ? `eval:${t.completionEvaluation};` : ''}${t.linkedActivityId ? `link:${t.linkedActivityId};` : ''}`;
          await supabase.from('tasks').upsert({
            id: t.id,
            user_id: this.currentUser.id,
            title: t.title,
            subject: t.subject || 'Khác',
            deadline: t.deadline || new Date().toISOString().split('T')[0],
            deadline_type: t.deadline_type || 'soft',
            importance: Number(t.importance) || 7,
            difficulty_workload: Number(t.difficultyWorkload) || 6,
            estimated_minutes: Number(t.estimatedMinutes) > 0 ? Number(t.estimatedMinutes) : null,
            status: t.status || 'not_started',
            time_slot: t.timeSlot || '',
            notes: notesMeta
          });
        }
      }

      // Sync timetable
      if (this.userData.timetable && this.userData.timetable.length > 0) {
        for (const s of this.userData.timetable) {
          const notesPayload = s.isFixed
            ? `__meta__:${JSON.stringify({
              session: s.session || null,
              periodStart: s.periodStart ?? null,
              periodEnd: s.periodEnd ?? null,
              khungGio: s.khungGio || "",
              scheduleType: s.scheduleType || null,
              notes: s.notes || ""
            })}`
            : (s.notes || "");

          await supabase.from('timetable').upsert({
            id: s.id,
            user_id: this.currentUser.id,
            day_of_week: Number(s.dayOfWeek) || 2,
            start_time: s.startTime || "",
            end_time: s.endTime || "",
            subject: s.subject || "Môn học",
            room: s.room || "",
            is_fixed: !!s.isFixed,
            linked_task_id: s.linkedTaskId || null,
            notes: notesPayload
          });
        }
      }
    } catch (err) {
      console.warn("Supabase background sync:", err);
    }
  }

  applyThemeToDOM() {
    const theme = this.userData?.theme || "light";
    document.documentElement.setAttribute('data-theme', theme);

    const themeColor = this.userData?.themeColor || "#10b981";
    document.documentElement.style.setProperty('--primary-500', themeColor);
    document.documentElement.style.setProperty('--primary-600', themeColor);

    const fontSize = this.userData?.fontSize || "medium";
    if (fontSize === 'small') {
      document.documentElement.style.fontSize = "14px";
    } else if (fontSize === 'large') {
      document.documentElement.style.fontSize = "18px";
    } else {
      document.documentElement.style.fontSize = "16px";
    }
  }

  // ---------------- SUBSCRIPTIONS ----------------
  subscribe(callback) {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(cb => cb !== callback);
    };
  }

  notify() {
    this.listeners.forEach(cb => {
      try {
        cb(this.getState());
      } catch (e) {
        console.error("Error in state subscriber callback:", e);
      }
    });
  }

  getState() {
    return {
      currentUser: this.currentUser,
      isLoggedIn: !!this.currentUser,
      data: this.userData,
      globalTimer: this.globalTimer
    };
  }

  // ---------------- GLOBAL PERSISTENT TIMER ----------------
  loadGlobalTimer() {
    try {
      const raw = localStorage.getItem(TIMER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.running && parsed.endTime) {
          const rem = Math.max(0, Math.ceil((parsed.endTime - Date.now()) / 1000));
          parsed.remainingSeconds = rem;
          if (rem <= 0) {
            parsed.running = false;
          }
        }
        return parsed;
      }
    } catch (e) { }
    return {
      running: false,
      endTime: null,
      durationMinutes: 25,
      remainingSeconds: 25 * 60,
      title: "Phiên học tập"
    };
  }

  saveGlobalTimer() {
    try {
      localStorage.setItem(TIMER_KEY, JSON.stringify(this.globalTimer));
    } catch (e) { }
  }

  setTimerDuration(minutes) {
    const mins = Math.max(1, Number(minutes) || 25);
    this.globalTimer.durationMinutes = mins;
    this.globalTimer.remainingSeconds = mins * 60;
    this.globalTimer.endTime = null;
    this.globalTimer.running = false;
    this.saveGlobalTimer();
    this.notify();
  }

  startTimer(minutes) {
    const mins = minutes ? Math.max(1, Number(minutes)) : (this.globalTimer.durationMinutes || 25);
    const totalSecs = mins * 60;
    this.globalTimer.durationMinutes = mins;
    this.globalTimer.remainingSeconds = totalSecs;
    this.globalTimer.endTime = Date.now() + totalSecs * 1000;
    this.globalTimer.running = true;
    this.saveGlobalTimer();
    this.notify();
  }

  pauseTimer() {
    if (this.globalTimer.running && this.globalTimer.endTime) {
      this.globalTimer.remainingSeconds = Math.max(0, Math.ceil((this.globalTimer.endTime - Date.now()) / 1000));
    }
    this.globalTimer.running = false;
    this.globalTimer.endTime = null;
    this.saveGlobalTimer();
    this.notify();
  }

  resumeTimer() {
    if (this.globalTimer.remainingSeconds <= 0) {
      this.globalTimer.remainingSeconds = (this.globalTimer.durationMinutes || 25) * 60;
    }
    this.globalTimer.endTime = Date.now() + this.globalTimer.remainingSeconds * 1000;
    this.globalTimer.running = true;
    this.saveGlobalTimer();
    this.notify();
  }

  resetTimer(minutes) {
    const mins = minutes ? Math.max(1, Number(minutes)) : (this.globalTimer.durationMinutes || 25);
    this.globalTimer.durationMinutes = mins;
    this.globalTimer.remainingSeconds = mins * 60;
    this.globalTimer.endTime = null;
    this.globalTimer.running = false;
    this.saveGlobalTimer();
    this.notify();
  }

  getRemainingTimerSeconds() {
    if (this.globalTimer.running && this.globalTimer.endTime) {
      const rem = Math.max(0, Math.ceil((this.globalTimer.endTime - Date.now()) / 1000));
      this.globalTimer.remainingSeconds = rem;
      if (rem <= 0) {
        this.globalTimer.running = false;
        this.saveGlobalTimer();
      }
      return rem;
    }
    return this.globalTimer.remainingSeconds || 0;
  }

  // ---------------- TWO-WAY SYNC: DATE & TIME HELPERS ----------------
  getDateForDayOfWeek(dayOfWeek) {
    const now = new Date();
    const currentDay = now.getDay() === 0 ? 8 : now.getDay() + 1; // 2..8
    const diff = (Number(dayOfWeek) || 2) - currentDay;
    const targetDate = new Date(now.getTime() + diff * 86400000);
    return targetDate.toISOString().split('T')[0];
  }

  getDayOfWeekFromDate(dateStr) {
    if (!dateStr) return 2;
    const d = new Date(dateStr);
    const day = d.getDay();
    return day === 0 ? 8 : day + 1;
  }

  // ---------------- TWO-WAY SYNC: TASKS & TIMETABLE ----------------
  addTask(task) {
    if (!this.userData) return null;
    const newTask = {
      id: `task-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      status: "not_started",
      subtasks: [],
      knowledgeGaps: [],
      rescheduleCount: 0,
      actualMinutes: null,
      deadlineType: task.deadlineType || "soft",
      importance: Number(task.importance) || 7,
      difficultyWorkload: Number(task.difficultyWorkload) || 6,
      deadlineProximity: Number(task.deadlineProximity) || 6,
      lossConsequence: Number(task.lossConsequence) || 6,
      prerequisiteRequirement: Number(task.prerequisiteRequirement) || 6,
      estimatedMinutes: Number(task.estimatedMinutes) > 0 ? Number(task.estimatedMinutes) : null,
      reminderSent24h: false,
      ...task
    };

    // TWO-WAY SYNC: Create matching slot in "Thời khóa biểu các hoạt động khác"
    if (!newTask.linkedActivityId) {
      const dayOfWeek = this.getDayOfWeekFromDate(newTask.deadline);
      let startTime = newTask.startTime || "";
      let endTime = newTask.endTime || "";
      if (!startTime && newTask.timeSlot && newTask.timeSlot.includes('-')) {
        const parts = newTask.timeSlot.split('-').map(s => s.trim());
        startTime = parts[0] || "";
        endTime = parts[1] || "";
      }
      const newSlot = {
        id: `slot-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        dayOfWeek: dayOfWeek,
        startTime,
        endTime,
        subject: newTask.title,
        room: "",
        deadline: newTask.deadline || "",
        isFixed: false,
        linkedTaskId: newTask.id,
        notes: newTask.subject || "Khác"
      };
      newTask.linkedActivityId = newSlot.id;
      this.userData.timetable.push(newSlot);
    }

    this.userData.tasks.unshift(newTask);
    this.saveUserData();
    return newTask;
  }

  updateTask(taskId, updates) {
    if (!this.userData) return null;
    const task = this.userData.tasks.find(t => t.id === taskId);
    if (task) {
      Object.assign(task, updates);

      // TWO-WAY SYNC: Update linked timetable slot
      const linkedSlot = this.userData.timetable.find(s => s.linkedTaskId === taskId || s.id === task.linkedActivityId);
      if (linkedSlot) {
        if (updates.title) linkedSlot.subject = updates.title;
        if (updates.deadline) {
          linkedSlot.deadline = updates.deadline;
          linkedSlot.dayOfWeek = this.getDayOfWeekFromDate(updates.deadline);
        }
        if (updates.startTime !== undefined) linkedSlot.startTime = updates.startTime;
        if (updates.endTime !== undefined) linkedSlot.endTime = updates.endTime;
        if (updates.timeSlot !== undefined && updates.startTime === undefined) {
          const times = String(updates.timeSlot || '').split('-').map(s => s.trim());
          linkedSlot.startTime = times[0] || "";
          linkedSlot.endTime = times[1] || "";
        }
        if (updates.completionEvaluation) {
          linkedSlot.completionEvaluation = updates.completionEvaluation;
        }
      }

      this.saveUserData();
    }
    return task;
  }

  async deleteTask(taskId) {
    if (!this.userData) return;
    const task = this.userData.tasks.find(t => t.id === taskId);
    const linkedSlotIds = new Set(
      (this.userData.timetable || [])
        .filter(s => s.linkedTaskId === taskId || (task?.linkedActivityId && s.id === task.linkedActivityId))
        .map(s => s.id)
    );
    if (task?.linkedActivityId) linkedSlotIds.add(task.linkedActivityId);

    this.userData.tasks = this.userData.tasks.filter(t => t.id !== taskId);
    // TWO-WAY SYNC: Also remove from timetable ("Các Hoạt Động Khác")
    this.userData.timetable = this.userData.timetable.filter(
      s => s.linkedTaskId !== taskId && !linkedSlotIds.has(s.id)
    );

    try {
      if (this.currentUser) {
        const key = this.getUserDataKey(this.currentUser.id);
        localStorage.setItem(key, JSON.stringify(this.userData));
      }
    } catch (e) {}

    const supabase = getSupabase();
    if (supabase && this.currentUser) {
      try {
        await supabase.from('tasks').delete().eq('id', taskId).eq('user_id', this.currentUser.id);
        await supabase.from('timetable').delete().eq('linked_task_id', taskId).eq('user_id', this.currentUser.id);
        for (const sid of linkedSlotIds) {
          await supabase.from('timetable').delete().eq('id', sid).eq('user_id', this.currentUser.id);
        }
      } catch (err) {
        console.warn("Supabase deleteTask error:", err);
      }
    }

    this.notify();
  }

  completeTask(taskId) {
    if (!this.userData) return null;
    const task = this.userData.tasks.find(t => t.id === taskId);
    if (task) {
      task.status = 'completed';
      task.completedAt = new Date().toISOString();

      // TWO-WAY SYNC: Update linked slot in timetable
      const linkedSlot = this.userData.timetable.find(s => s.linkedTaskId === taskId || s.id === task.linkedActivityId);
      if (linkedSlot) {
        linkedSlot.completed = true;
        linkedSlot.status = 'completed';
        if (!linkedSlot.completionEvaluation) {
          linkedSlot.completionEvaluation = 'Tốt';
        }
      }

      this.saveUserData();
    }
    return task;
  }

  setTaskEvaluation(taskId, evaluation) {
    if (!this.userData) return null;
    const task = this.userData.tasks.find(t => t.id === taskId);
    if (task) {
      task.completionEvaluation = evaluation; // 'Tốt' | 'Khá' | 'Chưa Tốt'

      // TWO-WAY SYNC
      const linkedSlot = this.userData.timetable.find(s => s.linkedTaskId === taskId || s.id === task.linkedActivityId);
      if (linkedSlot) {
        linkedSlot.completionEvaluation = evaluation;
      }
      this.saveUserData();
    }
    return task;
  }

  addScheduleSlot(slot) {
    if (!this.userData) return null;
    const newSlot = {
      id: `slot-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      dayOfWeek: Number(slot.dayOfWeek) || 2,
      startTime: slot.startTime || "",
      endTime: slot.endTime || "",
      subject: slot.subject || "Môn học",
      room: slot.room || "",
      isFixed: !!slot.isFixed,
      session: slot.session || null,
      periodStart: slot.periodStart ?? null,
      periodEnd: slot.periodEnd ?? null,
      khungGio: slot.khungGio || "",
      scheduleType: slot.scheduleType || null,
      linkedTaskId: slot.linkedTaskId || null,
      completionEvaluation: slot.completionEvaluation || null,
      notes: slot.notes || ""
    };

    // TWO-WAY SYNC: If added to "Thời khóa biểu các hoạt động khác", automatically create a task in Deadline cần làm
    if (!newSlot.isFixed && !newSlot.linkedTaskId) {
      const calculatedDeadline = slot.deadline || this.getDateForDayOfWeek(newSlot.dayOfWeek);
      const linkedTask = {
        id: `task-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        title: newSlot.subject,
        subject: "Khác",
        deadline: calculatedDeadline,
        timeSlot: `${newSlot.startTime} - ${newSlot.endTime}`,
        importance: 7,
        difficultyWorkload: 6,
        estimatedMinutes: Number(slot.estimatedMinutes) > 0 ? Number(slot.estimatedMinutes) : null,
        status: "not_started",
        linkedActivityId: newSlot.id,
        completionEvaluation: newSlot.completionEvaluation || null,
        reminderSent24h: false
      };
      newSlot.linkedTaskId = linkedTask.id;
      this.userData.tasks.unshift(linkedTask);
    }

    this.userData.timetable.push(newSlot);
    this.saveUserData();
    return newSlot;
  }

  updateScheduleSlot(slotId, updates) {
    if (!this.userData) return null;
    const slot = this.userData.timetable.find(s => s.id === slotId);
    if (slot) {
      Object.assign(slot, updates);

      // TWO-WAY SYNC: Update linked task
      if (!slot.isFixed) {
        const linkedTask = this.userData.tasks.find(t => t.id === slot.linkedTaskId || t.linkedActivityId === slotId);
        if (linkedTask) {
          if (updates.subject) linkedTask.title = updates.subject;
          if (updates.deadline) {
            linkedTask.deadline = updates.deadline;
            slot.dayOfWeek = this.getDayOfWeekFromDate(updates.deadline);
          } else if (updates.dayOfWeek) {
            linkedTask.deadline = this.getDateForDayOfWeek(updates.dayOfWeek);
          }
          if (updates.estimatedMinutes !== undefined) {
            linkedTask.estimatedMinutes = Number(updates.estimatedMinutes) > 0 ? Number(updates.estimatedMinutes) : null;
          }
          if (updates.startTime !== undefined || updates.endTime !== undefined) {
            if (slot.startTime && slot.endTime) linkedTask.timeSlot = `${slot.startTime} - ${slot.endTime}`;
            else if (slot.startTime) linkedTask.timeSlot = `Từ ${slot.startTime}`;
            else linkedTask.timeSlot = "";
          }
          if (updates.completionEvaluation) {
            linkedTask.completionEvaluation = updates.completionEvaluation;
          }
        }
      }

      this.saveUserData();
    }
    return slot;
  }

  async deleteScheduleSlot(slotId) {
    if (!this.userData) return;
    const slot = this.userData.timetable.find(s => s.id === slotId);
    const linkedTaskIds = new Set(
      (this.userData.tasks || [])
        .filter(t => t.id === slot?.linkedTaskId || t.linkedActivityId === slotId)
        .map(t => t.id)
    );
    if (slot?.linkedTaskId) linkedTaskIds.add(slot.linkedTaskId);

    this.userData.timetable = this.userData.timetable.filter(s => s.id !== slotId);

    // TWO-WAY SYNC: Remove linked tasks from "Deadlines cần làm"
    if (linkedTaskIds.size > 0) {
      this.userData.tasks = this.userData.tasks.filter(
        t => !linkedTaskIds.has(t.id) && t.linkedActivityId !== slotId
      );
    }

    try {
      if (this.currentUser) {
        const key = this.getUserDataKey(this.currentUser.id);
        localStorage.setItem(key, JSON.stringify(this.userData));
      }
    } catch (e) {}

    const supabase = getSupabase();
    if (supabase && this.currentUser) {
      try {
        await supabase.from('timetable').delete().eq('id', slotId).eq('user_id', this.currentUser.id);
        for (const tid of linkedTaskIds) {
          await supabase.from('tasks').delete().eq('id', tid).eq('user_id', this.currentUser.id);
        }
      } catch (err) {
        console.warn("Supabase deleteScheduleSlot error:", err);
      }
    }

    this.notify();
  }

  // Set or replace timetable slots (used when user uploads Excel/CSV/JSON/TXT)
  async setTimetableSlots(slots, isFixed, mode = 'replace') {
    if (!this.userData) return;

    const supabase = getSupabase();
    if (mode === 'replace') {
      let oldLinkedTaskIds = [];
      if (!isFixed) {
        oldLinkedTaskIds = this.userData.timetable.filter(s => !s.isFixed).map(s => s.linkedTaskId).filter(Boolean);
        this.userData.tasks = this.userData.tasks.filter(t => !oldLinkedTaskIds.includes(t.id));
      }
      this.userData.timetable = this.userData.timetable.filter(s => s.isFixed !== !!isFixed);

      if (supabase && this.currentUser) {
        try {
          await supabase.from('timetable').delete().eq('user_id', this.currentUser.id).eq('is_fixed', !!isFixed);
          for (const tid of oldLinkedTaskIds) {
            await supabase.from('tasks').delete().eq('id', tid).eq('user_id', this.currentUser.id);
          }
        } catch (err) {
          console.warn("Supabase replace delete error:", err);
        }
      }
    }

    slots.forEach((s, idx) => {
      const newSlot = {
        id: `slot-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`,
        dayOfWeek: Number(s.dayOfWeek) || 2,
        startTime: s.startTime || "",
        endTime: s.endTime || "",
        subject: s.subject || "Môn học",
        room: s.room || "",
        isFixed: !!isFixed,
        session: s.session || null,
        periodStart: s.periodStart ?? null,
        periodEnd: s.periodEnd ?? null,
        khungGio: s.khungGio || "",
        scheduleType: s.scheduleType || null,
        linkedTaskId: s.linkedTaskId || null,
        completionEvaluation: s.completionEvaluation || null,
        notes: s.notes || ""
      };
      this.userData.timetable.push(newSlot);
    });

    this.saveUserData();
  }

  async clearTimetableByType(isFixed) {
    if (!this.userData) return;

    if (!isFixed) {
      const linkedTaskIds = new Set(
        (this.userData.timetable || [])
          .filter(s => !s.isFixed && s.linkedTaskId)
          .map(s => s.linkedTaskId)
      );
      this.userData.tasks = (this.userData.tasks || []).filter(t => !linkedTaskIds.has(t.id) && t.linkedActivityId == null);
      this.userData.timetable = (this.userData.timetable || []).filter(s => !!s.isFixed);

      try {
        if (this.currentUser) {
          localStorage.setItem(this.getUserDataKey(this.currentUser.id), JSON.stringify(this.userData));
        }
      } catch (e) {}

      const supabase = getSupabase();
      if (supabase && this.currentUser) {
        try {
          await supabase.from('timetable').delete().eq('user_id', this.currentUser.id).eq('is_fixed', false);
          for (const tid of linkedTaskIds) {
            await supabase.from('tasks').delete().eq('id', tid).eq('user_id', this.currentUser.id);
          }
        } catch (e) {
          console.warn("Supabase clearTimetableByType(false) error:", e);
        }
      }
    } else {
      this.userData.timetable = (this.userData.timetable || []).filter(s => !s.isFixed);
      try {
        if (this.currentUser) {
          localStorage.setItem(this.getUserDataKey(this.currentUser.id), JSON.stringify(this.userData));
        }
      } catch (e) {}

      const supabase = getSupabase();
      if (supabase && this.currentUser) {
        try {
          await supabase.from('timetable').delete().eq('user_id', this.currentUser.id).eq('is_fixed', true);
        } catch (e) {
          console.warn("Supabase clearTimetableByType(true) error:", e);
        }
      }
    }

    this.notify();
  }

  // ---------------- NOTIFICATIONS ----------------
  addNotification(notif) {
    if (!this.userData) return;
    const newNotif = {
      id: `notif-${Date.now()}`,
      time: "Vừa xong",
      read: false,
      priority: notif.priority || "medium",
      ...notif
    };
    this.userData.notifications.unshift(newNotif);
    this.saveUserData();
    return newNotif;
  }

  markNotificationAsRead(notifId) {
    if (!this.userData) return;
    if (notifId === 'all') {
      this.userData.notifications.forEach(n => n.read = true);
    } else {
      const target = this.userData.notifications.find(n => n.id === notifId);
      if (target) target.read = true;
    }
    this.saveUserData();
  }

  clearNotifications() {
    if (!this.userData) return;
    this.userData.notifications = [];
    this.saveUserData();
  }

  // ---------------- APP PREFERENCES ----------------
  setTheme(theme) {
    if (!this.userData) return;
    this.userData.theme = theme;
    this.saveUserData();
    this.applyThemeToDOM();
  }

  setThemeColor(color) {
    if (!this.userData) return;
    this.userData.themeColor = color;
    this.saveUserData();
    this.applyThemeToDOM();
  }

  setFontSize(size) {
    if (!this.userData) return;
    this.userData.fontSize = size;
    this.saveUserData();
    this.applyThemeToDOM();
  }

  setMode(newMode) {
    if (!this.userData) return;
    this.userData.currentMode = newMode;
    this.saveUserData();
  }

  saveCheckIn(checkInData) {
    if (!this.userData) return;
    const now = new Date();
    const sleepTime = checkInData.sleepTime || this.userData.settings?.sleepStart || "23:00";
    const [sh, sm] = sleepTime.split(':').map(Number);
    const sleepDate = new Date();
    sleepDate.setHours(sh || 23, sm || 0, 0, 0);
    if (sleepDate <= now) {
      sleepDate.setDate(sleepDate.getDate() + 1);
    }
    const diffMins = Math.max(30, Math.round((sleepDate - now) / 60000));
    const availableMinutes = checkInData.availableMinutes || diffMins;

    this.userData.todayCheckIn = {
      ...checkInData,
      energyLevel: checkInData.energyLevel || (this.userData.currentMode === 'low_energy' ? 'low' : 'good'),
      sleepTime,
      wakeTime: checkInData.wakeTime || this.userData.settings?.sleepEnd || "06:30",
      availableMinutes,
      remainingHoursBeforeBed: parseFloat((diffMins / 60).toFixed(1)),
      date: new Date().toISOString().split('T')[0],
      completedAt: new Date().toISOString()
    };
    if (checkInData.energyLevel) {
      this.userData.currentMode = checkInData.energyLevel === 'low' ? 'low_energy' : 'normal';
    }
    this.saveUserData();
  }

  saveSettings(newSettings) {
    if (!this.userData) return;
    this.userData.settings = {
      ...this.userData.settings,
      ...newSettings
    };
    this.saveUserData();
  }

  updateProfile(profileData) {
    if (!this.currentUser) return;
    Object.assign(this.currentUser, profileData);
    const acc = this.accounts.find(a => a.id === this.currentUser.id);
    if (acc) Object.assign(acc, profileData);
    this.saveAccounts();

    const supabase = getSupabase();
    if (supabase) {
      supabase.from('profiles').update({
        name: this.currentUser.name,
        grade: this.currentUser.grade,
        school: this.currentUser.school,
        target_exam: this.currentUser.targetExam,
        password: this.currentUser.password
      }).eq('id', this.currentUser.id).then();
    }

    this.notify();
  }

  resetUserData() {
    if (!this.currentUser) return;
    this.userData = this.createDefaultUserData(this.currentUser.id);
    this.saveUserData();
    this.applyThemeToDOM();
  }
}

export const store = new StateStore();
