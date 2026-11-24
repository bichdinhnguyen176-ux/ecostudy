/**
 * ECOSTUDY CENTRAL STATE STORE
 * Manages multi-user authentication, data isolation, LocalStorage persistence,
 * reactive state subscriptions, timetable schedules, tasks, notifications, and settings.
 */

import { getSupabase } from './supabaseClient.js';

const ACCOUNTS_STORAGE_KEY = "ECOSTUDY_ACCOUNTS_V2";
const SESSION_KEY = "ECOSTUDY_CURRENT_USER_V2";
const DATA_PREFIX = "ECOSTUDY_USER_DATA_V2_";

// Initial tasks for new student account (empty by default - web trắng cho người mới)
const getDefaultInitialTasks = () => [];

// Default initial timetable slots (empty by default)
const getDefaultInitialTimetable = () => [];

// Default initial notifications (empty/welcome notification)
const getDefaultInitialNotifications = () => [
  {
    id: `notif-${Date.now()}`,
    type: "system",
    title: "Chào mừng đến với EcoStudy! 🌱",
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
    this.userData = this.loadUserData(this.currentUser?.id);

    // Apply saved theme to <html> tag immediately
    this.applyThemeToDOM();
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
    } catch (e) {}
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
    } catch (e) {}
    return null;
  }

  saveCurrentSession(userId) {
    try {
      if (userId) {
        localStorage.setItem(SESSION_KEY, userId);
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch (e) {}
  }

  login(identifier, password) {
    const cleanId = (identifier || '').trim().toLowerCase();
    const account = this.accounts.find(a => 
      (a.email.toLowerCase() === cleanId || a.phone === cleanId) && a.password === password
    );
    if (!account) {
      throw new Error("Email/Số điện thoại hoặc mật khẩu không chính xác.");
    }
    if (cleanId === 'bichdinhnguyen176@gmail.com') {
      account.role = 'admin';
    }
    this.currentUser = account;
    this.saveCurrentSession(account.id);
    this.userData = this.loadUserData(account.id);
    this.applyThemeToDOM();
    this.notify();
    return account;
  }

  register({ name, email, phone, password, grade }) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPhone = (phone || '').trim();

    if (!name || name.trim().length < 2) throw new Error("Vui lòng nhập họ và tên hợp lệ.");
    if (!cleanEmail && !cleanPhone) throw new Error("Vui lòng cung cấp email hoặc số điện thoại.");
    if (!password || password.length < 8) throw new Error("Mật khẩu bắt buộc phải từ 8 ký tự/chữ số trở lên để đảm bảo an toàn.");

    if (cleanEmail && this.accounts.some(a => a.email.toLowerCase() === cleanEmail)) {
      throw new Error("Email này đã được đăng ký tài khoản.");
    }
    if (cleanPhone && this.accounts.some(a => a.phone === cleanPhone)) {
      throw new Error("Số điện thoại này đã được đăng ký tài khoản.");
    }

    const isAdmin = cleanEmail === 'bichdinhnguyen176@gmail.com';

    const newAccount = {
      id: `student-${Date.now()}`,
      name: name.trim(),
      email: cleanEmail || `${cleanPhone}@phone.ecostudy.vn`,
      phone: cleanPhone || "",
      password,
      grade: grade || "Lớp 10",
      school: "",
      targetExam: "Tốt nghiệp THPT",
      role: isAdmin ? "admin" : "student",
      createdAt: new Date().toISOString()
    };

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
    this.saveCurrentSession(null);
    this.currentUser = null;
    this.userData = null;
    this.notify();
  }

  resetPassword(identifier, newPassword) {
    const cleanId = (identifier || '').trim().toLowerCase();
    const account = this.accounts.find(a => a.email.toLowerCase() === cleanId || a.phone === cleanId);
    if (!account) {
      throw new Error("Không tìm thấy tài khoản tương ứng với thông tin đã nhập.");
    }
    account.password = newPassword || "123";
    this.saveAccounts();
    return true;
  }

  // ---------------- USER DATA ISOLATION ----------------
  getUserDataKey(userId) {
    return `${DATA_PREFIX}${userId || 'default'}`;
  }

  createDefaultUserData(userId) {
    return {
      userId,
      currentMode: "normal", // 'normal' | 'low_energy' | 'rest_day' | 'exam_prep'
      theme: "light", // 'light' (xanh lơ nhạt) | 'dark'
      studyContinuousMinutes: 0,
      settings: {
        sleepStart: "23:00",
        sleepEnd: "06:30",
        breakIntervalMinutes: 45,
        breakDurationMinutes: 10,
        enableSmartRest: true,
        // Notifications settings
        notifyInApp: true,
        notifyEmail: true,
        notifySMS: false,
        targetEmail: this.currentUser?.email || "",
        targetPhone: this.currentUser?.phone || "",
        notifyStudyStart: true,
        notifyBreakTime: true,
        notifyDeadlineWarning: true,
        notifyBedtime: true,
        notifyWeeklyReport: true,
        // Service configurations (User environment config)
        googleClientId: "",
        smsApiKey: "",
        smtpHost: ""
      },
      tasks: [],
      timetable: [],
      notifications: getDefaultInitialNotifications(),
      todayCheckIn: null, // Chưa check-in -> để web hỏi câu hỏi khi bắt đầu!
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
          return false; // Tự động xóa nhiệm vụ đã hoàn thành sau 1 ngày theo yêu cầu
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
        // Ensure fields exist
        if (!parsed.tasks) parsed.tasks = [];
        if (!parsed.timetable) parsed.timetable = [];
        if (!parsed.notifications) parsed.notifications = [];
        if (!parsed.theme) parsed.theme = "light";

        this.cleanupOldCompletedTasks(parsed);

        // Clean any old template mock data so user gets a clean slate
        if (parsed.tasks && parsed.tasks.some(t => t.id === "task-1" && t.title?.includes("Tích phân"))) {
          parsed.tasks = [];
          parsed.timetable = [];
          parsed.todayCheckIn = null;
          parsed.weeklyStats = {
            completionRate: 0,
            onTimeRate: 0,
            totalStudyMinutes: 0,
            totalBreakMinutes: 0,
            rescheduledCount: 0,
            sleepAverageHours: 0,
            subjectBreakdown: {}
          };
          localStorage.setItem(key, JSON.stringify(parsed));
        }

        return parsed;
      }
    } catch (e) {
      console.warn("Could not read user data, initializing default.", e);
    }
    const defData = this.createDefaultUserData(userId);
    try {
      localStorage.setItem(key, JSON.stringify(defData));
    } catch (e) {}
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

  async syncToSupabase() {
    try {
      const supabase = getSupabase();
      if (!supabase || !this.currentUser || !this.userData) return;

      // Sync user profile
      await supabase.from('profiles').upsert({
        id: this.currentUser.id,
        name: this.currentUser.name,
        email: this.currentUser.email,
        phone: this.currentUser.phone,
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
        notify_in_app: this.userData.settings?.notifyInApp ?? true,
        notify_email: this.userData.settings?.notifyEmail ?? true,
        notify_sms: this.userData.settings?.notifySMS ?? false
      });

      // Sync today check-in if exists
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
          await supabase.from('tasks').upsert({
            id: t.id,
            user_id: this.currentUser.id,
            title: t.title,
            subject: t.subject || 'Khác',
            deadline: t.deadline || new Date().toISOString().split('T')[0],
            deadline_type: t.deadlineType || 'soft',
            importance: Number(t.importance) || 5,
            difficulty: Number(t.difficultyWorkload) || 5,
            estimated_minutes: Number(t.estimatedMinutes) || 45,
            status: t.status || 'not_started',
            priority_score: Number(t.priorityScore) || 5,
            completed_at: t.completedAt || null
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
      data: this.userData
    };
  }

  // ---------------- TASK ACTIONS ----------------
  addTask(task) {
    if (!this.userData) return null;
    const newTask = {
      id: `task-${Date.now()}`,
      status: "not_started",
      subtasks: [],
      knowledgeGaps: [],
      rescheduleCount: 0,
      actualMinutes: null,
      deadlineType: task.deadlineType || "soft",
      importance: Number(task.importance) || 5,
      difficultyWorkload: Number(task.difficultyWorkload) || 5,
      deadlineProximity: Number(task.deadlineProximity) || 5,
      lossConsequence: Number(task.lossConsequence) || 5,
      prerequisiteRequirement: Number(task.prerequisiteRequirement) || 5,
      estimatedMinutes: Number(task.estimatedMinutes) || 45,
      ...task
    };
    this.userData.tasks.unshift(newTask);
    this.saveUserData();
    return newTask;
  }

  updateTask(taskId, updates) {
    if (!this.userData) return null;
    const task = this.userData.tasks.find(t => t.id === taskId);
    if (task) {
      Object.assign(task, updates);
      this.saveUserData();
    }
    return task;
  }

  deleteTask(taskId) {
    if (!this.userData) return;
    this.userData.tasks = this.userData.tasks.filter(t => t.id !== taskId);
    this.saveUserData();

    const supabase = getSupabase();
    if (supabase) {
      supabase.from('tasks').delete().eq('id', taskId).then();
    }
  }

  // ---------------- TIMETABLE ACTIONS ----------------
  addScheduleSlot(slot) {
    if (!this.userData) return null;
    const newSlot = {
      id: `slot-${Date.now()}`,
      dayOfWeek: Number(slot.dayOfWeek) || 2,
      startTime: slot.startTime || "08:00",
      endTime: slot.endTime || "09:30",
      subject: slot.subject || "Môn học",
      room: slot.room || "",
      isFixed: !!slot.isFixed,
      linkedTaskId: slot.linkedTaskId || null,
      notes: slot.notes || ""
    };
    this.userData.timetable.push(newSlot);
    this.saveUserData();
    return newSlot;
  }

  updateScheduleSlot(slotId, updates) {
    if (!this.userData) return null;
    const slot = this.userData.timetable.find(s => s.id === slotId);
    if (slot) {
      Object.assign(slot, updates);
      this.saveUserData();
    }
    return slot;
  }

  deleteScheduleSlot(slotId) {
    if (!this.userData) return;
    this.userData.timetable = this.userData.timetable.filter(s => s.id !== slotId);
    this.saveUserData();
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

  completeTask(taskId) {
    if (!this.userData) return null;
    const task = this.userData.tasks.find(t => t.id === taskId);
    if (task) {
      task.status = 'completed';
      task.completedAt = new Date().toISOString();
      // Tự động xóa nhiệm vụ đã tick khỏi ô thời khóa biểu ở trang tổng quan
      this.userData.timetable = this.userData.timetable.filter(s => s.linkedTaskId !== taskId && s.subject !== task.title);
      this.saveUserData();
    }
    return task;
  }

  setTaskEvaluation(taskId, evaluation) {
    if (!this.userData) return null;
    const task = this.userData.tasks.find(t => t.id === taskId);
    if (task) {
      task.completionEvaluation = evaluation; // 'Tốt' | 'Khá' | 'Chưa Tốt'
      this.saveUserData();
    }
    return task;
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
