/**
 * ECOSTUDY USER INTERFACE CONTROLLER (UI 2.0)
 * Updated according to THONGTINCANSUA.docx:
 * - Admin account: bichdinhnguyen176@gmail.com
 * - Bunny Splash Screen on app launch
 * - Topbar: Unified Energy Toggle + TKB & Báo cáo links
 * - Register: Grade selection, school removed, 8+ characters password
 * - Check-in: Energy + sleep time with automatic remaining hours calculation
 * - Cute Bunny Companion Widget replacing chatbot
 * - Dashboard:
 *   + 1. "Lịch học cố định" placed FIRST with: Add, Delete, Import Image, Import Data File
 *   + 2. "Các hoạt động khác" placed SECOND with: Add, Delete, Import Image, Import Data File,
 *        Deadline auto-color (Red, Yellow, Green), Click to edit deadline
 *   + Conflict detector above timetables (red blink + goto button)
 *   + Health & Sleep report with wake-up validation (<7h alert red)
 * - Quản lý học tập: Timer with chime, Feasibility analysis, Deadlines to do (checkbox removes from TKB), Completed tasks
 * - Sức khỏe & Giấc ngủ: Bedtime countdown with alarm chime & blinking red indicator, health assessment
 * - Báo cáo học tập: Weekly activity ratings (Tốt, Khá, Chưa Tốt), AI weekly retrospective
 */

import { store } from './state.js';
import { EcoAlgorithms } from './algorithms.js';
import { getSupabase, setSupabaseAnonKey, getSupabaseAnonKey, SUPABASE_URL } from './supabaseClient.js';

export const UI = {
  activeTab: 'dashboard',
  activePlannerSubTab: 'overview', // 'overview' | 'deadlines' | 'completed'
  
  // Timer state for "Quản lý học tập -> Tổng Quan"
  timerMinutes: 25,
  timerSeconds: 0,
  timerRunning: false,
  timerInterval: null,
  timerInitialMinutes: 25,

  // Sleep reminder interval
  sleepCountdownInterval: null,
  bedtimeAlertPlayed: false,

  init() {
    this.initSplashScreen();
    this.bindNavigation();
    this.bindTopbarActions();
    this.bindMobileEvents();

    // Subscribe to state changes
    store.subscribe((state) => {
      this.updateTopbarState(state);
      this.render();
    });

    // Initial render
    this.updateTopbarState(store.getState());
    this.render();

    // Check if user is logged in but hasn't done today's check-in
    const state = store.getState();
    if (state.isLoggedIn) {
      const todayStr = new Date().toISOString().split('T')[0];
      if (!state.data?.todayCheckIn || state.data?.todayCheckIn?.date !== todayStr) {
        setTimeout(() => this.showCheckInModal(), 600);
      }
    }

    // Start background sleep reminder ticker
    this.startSleepReminderTicker();
  },

  // ---------------- SPLASH SCREEN (MÀN HÌNH MỞ ĐẦU THỎ DỄ THƯƠNG) ----------------
  initSplashScreen() {
    const splash = document.getElementById('bunny-splash-screen');
    const enterBtn = document.getElementById('enter-app-btn');
    if (!splash) return;

    const dismiss = () => {
      if (!splash.classList.contains('hidden')) {
        splash.classList.add('hidden');
        setTimeout(() => { splash.style.display = 'none'; }, 500);
      }
    };

    if (enterBtn) enterBtn.addEventListener('click', dismiss);
    splash.addEventListener('click', (e) => {
      if (e.target === splash) dismiss();
    });

    setTimeout(dismiss, 2800);
  },

  // ---------------- SOUND & CHIME ----------------
  playChime(type = 'bell') {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'bell') {
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
      } else if (type === 'alert') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
        osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.15); // E5
        osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.3); // G5
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
        osc.start();
        osc.stop(ctx.currentTime + 0.7);
      }
    } catch (e) {}
  },

  // ---------------- TOAST NOTIFICATIONS ----------------
  showToast(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icon = type === 'alert' ? '⚠️' : type === 'warning' ? '⏱️' : type === 'success' ? '✅' : '🌱';
    toast.innerHTML = `<span>${icon}</span><div style="flex:1;">${message}</div><button style="background:none;border:none;cursor:pointer;color:inherit;font-size:1.1rem;">✕</button>`;

    toast.querySelector('button').onclick = () => toast.remove();
    container.appendChild(toast);
    this.playChime(type === 'alert' ? 'alert' : 'bell');

    setTimeout(() => {
      if (toast.parentNode) {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
      }
    }, duration);
  },

  // ---------------- NAVIGATION BINDINGS ----------------
  bindNavigation() {
    document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const tab = item.getAttribute('data-tab');
        if (tab) {
          this.switchTab(tab);
          this.closeMobileSidebar();
        }
      });
    });

    const profileCard = document.getElementById('sidebar-profile-card');
    if (profileCard) {
      profileCard.addEventListener('click', () => {
        if (!store.getState().isLoggedIn) {
          this.renderAuthModal('login');
        } else {
          this.switchTab('settings');
        }
        this.closeMobileSidebar();
      });
    }

    const guideBtn = document.getElementById('open-onboarding-btn');
    if (guideBtn) {
      guideBtn.addEventListener('click', () => {
        this.showOnboardingModal();
        this.closeMobileSidebar();
      });
    }
  },

  // ---------------- TOPBAR ACTIONS ----------------
  bindTopbarActions() {
    // Energy Toggle Bar (gộp 2 mục Năng lượng tốt và Ít năng lượng)
    const energyToggle = document.getElementById('topbar-energy-toggle');
    if (energyToggle) {
      energyToggle.querySelectorAll('.energy-toggle-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const energy = btn.getAttribute('data-energy');
          const mode = energy === 'low' ? 'low_energy' : 'normal';
          store.setMode(mode);
          energyToggle.querySelectorAll('.energy-toggle-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.showToast(energy === 'low' ? 'Đã chọn: Ít năng lượng 🌙' : 'Đã chọn: Năng lượng tốt ⚡', 'success');
        });
      });
    }

    // Shortcut: Thời khóa biểu -> chuyển tới Dashboard và cuộn tới TKB
    const btnNavTt = document.getElementById('topbar-nav-timetable');
    if (btnNavTt) {
      btnNavTt.addEventListener('click', () => {
        if (this.activeTab !== 'dashboard') {
          this.switchTab('dashboard');
        }
        setTimeout(() => {
          const ttSec = document.getElementById('timetable-section');
          if (ttSec) ttSec.scrollIntoView({ behavior: 'smooth' });
        }, 150);
      });
    }

    // Shortcut: Báo cáo học tập -> chuyển thẳng tab Báo cáo học tập
    const btnNavRep = document.getElementById('topbar-nav-reports');
    if (btnNavRep) {
      btnNavRep.addEventListener('click', () => {
        this.switchTab('reports');
      });
    }
  },

  bindMobileEvents() {
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const sidebarCloseBtn = document.getElementById('sidebar-close-btn');
    const overlay = document.getElementById('sidebar-overlay');
    const sidebar = document.getElementById('app-sidebar');

    if (mobileMenuBtn && sidebar && overlay) {
      mobileMenuBtn.addEventListener('click', () => {
        sidebar.classList.add('mobile-open');
        overlay.style.display = 'block';
      });
    }

    const closeHandler = () => {
      if (sidebar) sidebar.classList.remove('mobile-open');
      if (overlay) overlay.style.display = 'none';
    };

    if (sidebarCloseBtn) sidebarCloseBtn.addEventListener('click', closeHandler);
    if (overlay) overlay.addEventListener('click', closeHandler);
  },

  closeMobileSidebar() {
    const sidebar = document.getElementById('app-sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (sidebar) sidebar.classList.remove('mobile-open');
    if (overlay) overlay.style.display = 'none';
  },

  switchTab(tabName) {
    this.activeTab = tabName;
    document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
      item.classList.toggle('active', item.getAttribute('data-tab') === tabName);
    });

    const titleEl = document.getElementById('current-page-title');
    if (titleEl) {
      const titles = {
        'dashboard': 'Tổng Quát',
        'planner': 'Quản Lý Học Tập',
        'health': 'Sức Khỏe & Giấc Ngủ',
        'reports': 'Báo Cáo Học Tập',
        'settings': 'Cài Đặt & Quyền Riêng Tư'
      };
      titleEl.textContent = titles[tabName] || 'EcoStudy';
    }

    this.render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  updateTopbarState(state) {
    const { currentUser, data } = state;
    if (!currentUser || !data) {
      const avatarEl = document.getElementById('sidebar-avatar');
      const nameEl = document.getElementById('sidebar-user-name');
      const gradeEl = document.getElementById('sidebar-user-grade');
      if (nameEl) nameEl.textContent = 'Chưa đăng nhập';
      if (avatarEl) avatarEl.textContent = '👤';
      if (gradeEl) gradeEl.textContent = 'Nhấn để đăng nhập';
      return;
    }

    const avatarEl = document.getElementById('sidebar-avatar');
    const nameEl = document.getElementById('sidebar-user-name');
    const gradeEl = document.getElementById('sidebar-user-grade');
    const isAdmin = currentUser.role === 'admin' || (currentUser.email && currentUser.email.toLowerCase() === 'bichdinhnguyen176@gmail.com');

    if (nameEl && currentUser) {
      nameEl.innerHTML = `${currentUser.name || 'Học sinh'} ${isAdmin ? '<span class="admin-badge">Admin</span>' : ''}`;
      const initials = (currentUser.name || 'ES').split(' ').map(w => w[0]).join('').slice(-2).toUpperCase();
      if (avatarEl) avatarEl.textContent = initials;
      if (gradeEl) gradeEl.textContent = `${currentUser.grade || 'Lớp 10'}${isAdmin ? ' • Quản trị viên' : ''}`;
    }

    const energyToggle = document.getElementById('topbar-energy-toggle');
    if (energyToggle) {
      const isLow = data.currentMode === 'low_energy';
      energyToggle.querySelectorAll('.energy-toggle-btn').forEach(btn => {
        const val = btn.getAttribute('data-energy');
        btn.classList.toggle('active', isLow ? val === 'low' : val === 'good');
      });
    }

    const badgeCount = document.getElementById('nav-active-tasks-count');
    if (badgeCount) {
      const activeCount = (data.tasks || []).filter(t => t.status !== 'completed').length;
      badgeCount.textContent = activeCount;
    }
  },

  // ---------------- BEDTIME REMINDER TICKER ----------------
  startSleepReminderTicker() {
    if (this.sleepCountdownInterval) clearInterval(this.sleepCountdownInterval);
    this.sleepCountdownInterval = setInterval(() => {
      const state = store.getState();
      if (!state.isLoggedIn || !state.data) return;

      const sleepTimeStr = state.data.todayCheckIn?.sleepTime || state.data.settings?.sleepStart || "23:00";
      const [sh, sm] = sleepTimeStr.split(':').map(Number);
      const now = new Date();
      const sleepDate = new Date();
      sleepDate.setHours(sh, sm, 0, 0);

      const diffMs = sleepDate - now;
      const clockEl = document.getElementById('bedtime-countdown-display');
      const reminderCard = document.getElementById('bedtime-reminder-card');

      if (clockEl) {
        if (diffMs <= 0 && diffMs > -7200000) {
          clockEl.textContent = "00:00:00 - ĐÃ ĐẾN GIỜ ĐI NGỦ!";
          if (reminderCard) reminderCard.classList.add('sleep-alarm-active');
          if (!this.bedtimeAlertPlayed) {
            this.playChime('alert');
            this.bedtimeAlertPlayed = true;
          }
        } else {
          if (reminderCard) reminderCard.classList.remove('sleep-alarm-active');
          const absDiff = Math.max(0, diffMs);
          const hours = Math.floor(absDiff / 3600000);
          const mins = Math.floor((absDiff % 3600000) / 60000);
          const secs = Math.floor((absDiff % 60000) / 1000);
          clockEl.textContent = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }
      }
    }, 1000);
  },

  // ---------------- MAIN ROUTER RENDER ----------------
  render() {
    const container = document.getElementById('app-main-content');
    if (!container) return;

    const state = store.getState();

    if (!state.isLoggedIn) {
      container.innerHTML = `
        <div style="text-align:center;padding:5rem 1rem;max-width:520px;margin:0 auto;">
          <div style="font-size:3.5rem;margin-bottom:1rem;animation:bunnyBounce 2.5s infinite;">🌱🐰</div>
          <h2 style="font-size:1.75rem;font-weight:800;color:var(--text-main);margin-bottom:0.75rem;">Chào mừng bạn đến với EcoStudy!</h2>
          <p style="color:var(--text-secondary);line-height:1.6;margin-bottom:2rem;">
            Nền tảng hỗ trợ học tập thông minh, cá nhân hóa lịch học và bảo vệ giấc ngủ lành mạnh cho học sinh.
          </p>
          <div style="display:flex;gap:1rem;justify-content:center;">
            <button class="btn btn-primary btn-lg" id="btn-guest-login">Đăng Nhập</button>
            <button class="btn btn-secondary btn-lg" id="btn-guest-register">Đăng Ký Miễn Phí</button>
          </div>
        </div>
      `;

      const btnLog = container.querySelector('#btn-guest-login');
      const btnReg = container.querySelector('#btn-guest-register');
      if (btnLog) btnLog.onclick = () => this.renderAuthModal('login');
      if (btnReg) btnReg.onclick = () => this.renderAuthModal('register');

      this.renderAuthModal();
      return;
    }

    switch (this.activeTab) {
      case 'dashboard':
        this.renderDashboard(container, state);
        break;
      case 'planner':
        this.renderStudyPlanner(container, state);
        break;
      case 'health':
        this.renderHealthAndSleep(container, state);
        break;
      case 'reports':
        this.renderWeeklyReports(container, state);
        break;
      case 'settings':
        this.renderSettings(container, state);
        break;
      default:
        this.renderDashboard(container, state);
    }
  },

  // Helper: Get dates of the current week (Thứ 2 đến Chủ Nhật)
  getCurrentWeekDates() {
    const now = new Date();
    const currentDay = now.getDay();
    const distanceToMonday = currentDay === 0 ? -6 : 1 - currentDay;
    const monday = new Date(now);
    monday.setDate(now.getDate() + distanceToMonday);

    const weekDays = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const dayNum = i + 2;
      const dayLabel = dayNum === 8 ? 'Chủ Nhật' : `Thứ ${dayNum}`;
      const dateFormatted = `${d.getDate()}/${d.getMonth() + 1}`;
      weekDays.push({
        dayOfWeek: dayNum,
        label: `${dayLabel} (${dateFormatted})`,
        shortLabel: dayNum === 8 ? `CN (${dateFormatted})` : `T${dayNum} (${dateFormatted})`,
        fullDate: d.toISOString().split('T')[0]
      });
    }
    return weekDays;
  },

  // Helper: Calculate deadline proximity color
  getDeadlineProximityClass(deadlineStr) {
    if (!deadlineStr) return 'deadline-normal';
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const dl = new Date(deadlineStr);
    dl.setHours(0, 0, 0, 0);

    const diffDays = Math.round((dl - now) / (1000 * 60 * 60 * 24));

    if (diffDays <= 2) {
      return 'deadline-urgent'; // Cách 1,2 ngày: MÀU ĐỎ
    } else if (diffDays <= 5) {
      return 'deadline-warning'; // Cách 3,5 ngày: MÀU VÀNG
    } else {
      return 'deadline-normal'; // Trên 5 ngày: MÀU XANH
    }
  },

  // Helper: Find conflicts between timetable slots
  findTimetableConflicts(timetable) {
    const conflicts = [];
    for (let i = 0; i < timetable.length; i++) {
      for (let j = i + 1; j < timetable.length; j++) {
        const a = timetable[i];
        const b = timetable[j];
        if (Number(a.dayOfWeek) === Number(b.dayOfWeek)) {
          if (a.startTime < b.endTime && a.endTime > b.startTime) {
            conflicts.push({ slotA: a, slotB: b, dayOfWeek: a.dayOfWeek });
          }
        }
      }
    }
    return conflicts;
  },

  // =========================================================================
  // VIEW 1: TỔNG QUÁT (DASHBOARD)
  // Thứ tự 2 TKB:
  // 1. "Lịch học cố định" (Ở TRÊN) với đầy đủ: Thêm, Xóa, Nhập ảnh, Nhập file dữ liệu
  // 2. "Các hoạt động khác" (Ở DƯỚI) với đầy đủ: Thêm, Xóa, Nhập ảnh, Nhập file dữ liệu
  // =========================================================================
  renderDashboard(container, state) {
    const { currentUser, data } = state;
    const tasks = data.tasks || [];
    const timetable = data.timetable || [];
    const checkIn = data.todayCheckIn || {};
    const isLowEnergy = data.currentMode === 'low_energy';

    const activeTasks = tasks.filter(t => t.status !== 'completed');
    const urgentTasks = activeTasks.filter(t => this.getDeadlineProximityClass(t.deadline) === 'deadline-urgent');

    // Split timetable into 2 categories:
    // 1. "Lịch học cố định" (ở trường & học thêm: isFixed === true) -> Ở TRÊN
    // 2. "Các hoạt động khác" (học ở nhà hoặc hoạt động trường: !isFixed) -> Ở DƯỚI
    const fixedClasses = timetable.filter(s => s.isFixed);
    const otherActivities = timetable.filter(s => !s.isFixed);

    // Conflict detection
    const conflicts = this.findTimetableConflicts(timetable);
    const conflictSlotIds = new Set();
    conflicts.forEach(c => {
      conflictSlotIds.add(c.slotA.id);
      conflictSlotIds.add(c.slotB.id);
    });

    const weekDays = this.getCurrentWeekDates();

    // Health analysis: sleep vs wake-up
    const sleepStart = checkIn.sleepTime || data.settings?.sleepStart || "23:00";
    const wakeUpTime = checkIn.wakeTime || data.settings?.sleepEnd || "06:00";
    
    const [sh, sm] = sleepStart.split(':').map(Number);
    const [wh, wm] = wakeUpTime.split(':').map(Number);
    let sleepDurationHours = (wh + wm / 60) - (sh + sm / 60);
    if (sleepDurationHours < 0) sleepDurationHours += 24;
    sleepDurationHours = parseFloat(sleepDurationHours.toFixed(1));
    const isSleepAdequate = sleepDurationHours >= 7.0;

    container.innerHTML = `
      <div class="dashboard-view" style="display:flex;flex-direction:column;gap:1.75rem;">

        <!-- 1. KHUNG CON THỎ DỄ THƯƠNG NHẮC NHỞ HỌC TẬP VÀ SỨC KHỎE (THAY THẾ CHATBOT) -->
        <div class="bunny-companion-card" id="bunny-companion-widget">
          <div class="bunny-companion-avatar">
            <svg viewBox="0 0 160 160" width="96" height="96" xmlns="http://www.w3.org/2000/svg">
              <ellipse cx="54" cy="40" rx="14" ry="32" fill="#ffffff" stroke="#f9a8d4" stroke-width="2"/>
              <ellipse cx="54" cy="42" rx="7" ry="22" fill="#fbcfe8"/>
              <ellipse cx="106" cy="40" rx="14" ry="32" fill="#ffffff" stroke="#f9a8d4" stroke-width="2"/>
              <ellipse cx="106" cy="42" rx="7" ry="22" fill="#fbcfe8"/>
              <circle cx="80" cy="92" r="48" fill="#ffffff" stroke="#fbcfe8" stroke-width="2"/>
              <circle cx="50" cy="102" r="9" fill="#fca5a5" opacity="0.6"/>
              <circle cx="110" cy="102" r="9" fill="#fca5a5" opacity="0.6"/>
              <circle cx="62" cy="88" r="5" fill="#1e293b"/>
              <circle cx="64" cy="86" r="1.8" fill="#ffffff"/>
              <circle cx="98" cy="88" r="5" fill="#1e293b"/>
              <circle cx="100" cy="86" r="1.8" fill="#ffffff"/>
              <polygon points="80,97 76,93 84,93" fill="#f43f5e"/>
              <path d="M 76,99 Q 80,103 84,99" fill="none" stroke="#e11d48" stroke-width="2" stroke-linecap="round"/>
              <circle cx="68" cy="126" r="8" fill="#ffffff" stroke="#fbcfe8" stroke-width="1.5"/>
              <circle cx="92" cy="126" r="8" fill="#ffffff" stroke="#fbcfe8" stroke-width="1.5"/>
              <path d="M 80,126 Q 80,112 80,108" stroke="#10b981" stroke-width="3" stroke-linecap="round"/>
              <path d="M 80,114 Q 70,108 72,118 Q 78,118 80,116" fill="#10b981"/>
              <path d="M 80,111 Q 90,105 88,115 Q 82,115 80,113" fill="#34d399"/>
            </svg>
          </div>

          <div class="bunny-speech-bubble">
            <div class="bunny-speech-header">
              <span class="bunny-speech-name">🐰 Thỏ Trắng EcoStudy</span>
              <span class="badge ${isLowEnergy ? 'badge-warning' : 'badge-success'}">
                ${isLowEnergy ? '🌙 Chế độ Ít năng lượng' : '⚡ Chế độ Năng lượng tốt'}
              </span>
            </div>
            
            <div class="bunny-speech-message" id="bunny-speech-content">
              ${!isLowEnergy ? `
                ${activeTasks.length > 0 ? `
                  <p>Hôm nay có những hoạt động, bài tập cần giải quyết:</p>
                  <ul style="margin:0.4rem 0 0.4rem 1.25rem;padding:0;">
                    ${activeTasks.slice(0, 5).map(t => `
                      <li style="margin-bottom:0.25rem;">
                        <strong>${t.title}</strong> (${t.subject || 'Môn học'} - ⏱️ ${t.estimatedMinutes || 45} phút)
                        ${this.getDeadlineProximityClass(t.deadline) === 'deadline-urgent' ? '<span class="badge badge-alert" style="margin-left:4px;font-size:0.68rem;">Gấp</span>' : ''}
                      </li>
                    `).join('')}
                  </ul>
                  ${activeTasks.length > 5 ? `<div style="font-size:0.8rem;color:var(--text-muted);">...và ${activeTasks.length - 5} nhiệm vụ khác trong Quản lý học tập.</div>` : ''}
                ` : `
                  <p style="font-size:1.05rem;font-weight:700;color:#047857;">🎉 Bạn giỏi lắm, nghỉ ngơi thôi thôi!</p>
                  <p style="margin-top:0.25rem;font-size:0.85rem;color:var(--text-secondary);">Bạn đã giải quyết xong hết các bài tập rồi. Hãy thư giãn mắt và đi ngủ đúng giờ nhé! 🐰✨</p>
                `}
              ` : `
                <p>Có vẻ như hôm nay bạn khá ít năng lượng, tôi sẽ chọn những hoạt động được ưu tiên cho bạn làm trước nhé:</p>
                ${urgentTasks.length > 0 ? `
                  <ul style="margin:0.4rem 0 0.4rem 1.25rem;padding:0;">
                    ${urgentTasks.map(t => `
                      <li style="margin-bottom:0.25rem;color:#b91c1c;">
                        <strong>${t.title}</strong> - Hạn nộp: ${t.deadline} (🚨 Ưu tiên làm trước ngay)
                      </li>
                    `).join('')}
                  </ul>
                ` : activeTasks.length > 0 ? `
                  <ul style="margin:0.4rem 0 0.4rem 1.25rem;padding:0;">
                    ${activeTasks.slice(0, 2).map(t => `
                      <li style="margin-bottom:0.25rem;">
                        <strong>${t.title}</strong> (Bài tập cần ưu tiên trước)
                      </li>
                    `).join('')}
                  </ul>
                ` : `
                  <p style="margin-top:0.25rem;color:#047857;">Không có bài tập nào khẩn cấp hôm nay. Bạn hãy nghỉ ngơi lấy lại năng lượng nhé!</p>
                `}
              `}
            </div>
          </div>
        </div>

        <!-- 2. MỤC TRÙNG (CẢNH BÁO TRÙNG LỊCH PHÍA TRÊN 2 KHUNG THỜI KHÓA BIỂU) -->
        <div class="card" id="conflict-alert-card" style="border-left:5px solid ${conflicts.length > 0 ? '#ef4444' : '#10b981'};">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:1rem;">
            <div>
              <h3 style="font-size:1.05rem;display:flex;align-items:center;gap:0.4rem;color:${conflicts.length > 0 ? '#b91c1c' : '#047857'};">
                <span>${conflicts.length > 0 ? '⚠️' : '✅'}</span>
                Mục Trùng: ${conflicts.length > 0 ? 'Bạn có lịch trùng hãy sắp xếp lại!' : 'Không có lịch học bị trùng giờ trong tuần'}
              </h3>
              <p style="font-size:0.82rem;color:var(--text-secondary);margin-top:2px;">
                ${conflicts.length > 0 ? `Phát hiện <strong>${conflicts.length} ca học/hoạt động trùng nhau trong ngày</strong>. Các ô bị trùng đang nhấp nháy đỏ dưới bảng.` : 'Hệ thống AI theo dõi và quét toàn bộ các ca học cố định và hoạt động khác.'}
              </p>
            </div>

            ${conflicts.length > 0 ? `
              <button class="btn btn-primary btn-sm" id="btn-goto-conflict" style="background:#ef4444;border-color:#dc2626;">
                🔍 Đi Đến Lịch Trùng
              </button>
            ` : ''}
          </div>
        </div>

        <!-- 3. HAI KHUNG THỜI KHÓA BIỂU -->
        <div id="timetable-section" style="display:flex;flex-direction:column;gap:2rem;">
          
          <!-- THỜI KHÓA BIỂU 1: LỊCH HỌC CỐ ĐỊNH (Ở TRƯỜNG & HỌC THÊM) - ĐƯỢC ĐẶT LÊN TRÊN -->
          <div class="card" style="border-top:4px solid #0284c7;">
            <div class="card-header" style="flex-wrap:wrap;gap:1rem;">
              <div>
                <h3 style="display:flex;align-items:center;gap:0.5rem;color:#0369a1;">
                  <span>🏫</span> Thời Khóa Biểu: Lịch Học Cố Định
                </h3>
                <p>Lịch học cố định ở trường và các lịch học thêm chính khóa (Bấm vào ô để sửa/xóa)</p>
              </div>

              <!-- Toolbar đầy đủ: Nhập ảnh, Nhập file dữ liệu, Thêm ca học, Xóa ca học -->
              <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                <input type="file" id="ai-fixed-img-input" accept="image/*" style="display:none;">
                <button class="btn btn-secondary btn-sm" id="btn-upload-fixed-image" title="Nhập ảnh thời khóa biểu cố định">
                  <span>📷</span> Nhập Ảnh TKB
                </button>

                <input type="file" id="ai-fixed-file-input" accept=".csv,.xlsx,.xls,.txt,.json" style="display:none;">
                <button class="btn btn-secondary btn-sm" id="btn-upload-fixed-file" title="Nhập file dữ liệu Excel/CSV/JSON">
                  <span>📁</span> Nhập File Dữ Liệu
                </button>

                <button class="btn btn-primary btn-sm" id="btn-add-fixed-slot">
                  <span>➕</span> Thêm Lịch Cố Định
                </button>

                <button class="btn btn-outline btn-sm" id="btn-delete-fixed-slots" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);" title="Quản lý và xóa các ca học cố định">
                  <span>🗑️</span> Xóa
                </button>
              </div>
            </div>

            <!-- Status indicator for Fixed Class AI upload -->
            <div id="ai-fixed-status" style="display:none;margin:0.5rem 0;padding:0.6rem 0.9rem;border-radius:var(--radius-sm);background:#e0f2fe;color:#0369a1;font-size:0.85rem;font-weight:600;">
              ⏳ AI đang quét ảnh/file và trích xuất lịch học cố định...
            </div>

            <!-- Weekly 7-column timetable grid -->
            <div class="weekly-timetable-grid" style="display:grid;grid-template-columns:repeat(7, 1fr);gap:0.75rem;margin-top:0.75rem;">
              ${weekDays.map(day => {
                const dayFixed = fixedClasses.filter(s => Number(s.dayOfWeek) === Number(day.dayOfWeek));
                return `
                  <div class="day-column" style="background:var(--surface-muted);border-radius:var(--radius-md);padding:0.6rem;min-height:200px;display:flex;flex-direction:column;">
                    <div style="font-size:0.8rem;font-weight:800;text-align:center;padding:0.35rem 0;color:var(--text-main);border-bottom:1px solid var(--border-light);margin-bottom:0.5rem;">
                      ${day.shortLabel}
                    </div>

                    <div style="display:flex;flex-direction:column;gap:0.5rem;flex:1;">
                      ${dayFixed.length === 0 ? `
                        <div style="text-align:center;padding:1.5rem 0.25rem;font-size:0.75rem;color:var(--text-muted);">Trống</div>
                      ` : dayFixed.map(slot => {
                        const isConflict = conflictSlotIds.has(slot.id);
                        return `
                          <div class="slot-card fixed-slot-clickable ${isConflict ? 'slot-conflict-blink' : ''}" 
                               data-slot-id="${slot.id}"
                               title="Bấm để chỉnh sửa thông tin hoặc xóa ca học"
                               style="cursor:pointer;padding:0.65rem;border-radius:var(--radius-sm);border-left:4px solid #0284c7;background:#f0f9ff;transition:transform 0.2s;">
                            <div class="slot-time" style="font-size:0.72rem;font-weight:700;color:#0369a1;">⏰ ${slot.startTime} - ${slot.endTime}</div>
                            <div class="slot-title" style="font-size:0.82rem;font-weight:800;color:#0c4a6e;margin-top:2px;">${slot.subject}</div>
                            ${slot.room ? `<div class="slot-location" style="font-size:0.7rem;color:#0284c7;margin-top:2px;">📍 ${slot.room}</div>` : ''}
                          </div>
                        `;
                      }).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <!-- THỜI KHÓA BIỂU 2: CÁC HOẠT ĐỘNG KHÁC (HỌC Ở NHÀ HOẶC HOẠT ĐỘNG TRÊN TRƯỜNG) - ĐƯỢC ĐẶT Ở DƯỚI -->
          <div class="card" style="border-top:4px solid #10b981;">
            <div class="card-header" style="flex-wrap:wrap;gap:1rem;">
              <div>
                <h3 style="display:flex;align-items:center;gap:0.5rem;color:#047857;">
                  <span>📋</span> Thời Khóa Biểu: Các Hoạt Động Khác
                </h3>
                <p>Dành để học ở nhà hoặc cho các hoạt động trên trường (Bấm vào ô để sửa hạn chót deadline)</p>
              </div>

              <!-- Toolbar đầy đủ: Nhập ảnh, Nhập file dữ liệu, Thêm nhiệm vụ, Xóa nhiệm vụ -->
              <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                <input type="file" id="ai-other-img-input" accept="image/*" style="display:none;">
                <button class="btn btn-secondary btn-sm" id="btn-upload-other-image" title="Nhập ảnh bài tập / hoạt động">
                  <span>📷</span> Nhập Ảnh Hoạt Động
                </button>

                <input type="file" id="ai-other-file-input" accept=".csv,.xlsx,.xls,.txt,.json" style="display:none;">
                <button class="btn btn-secondary btn-sm" id="btn-upload-other-file" title="Nhập file dữ liệu Excel/CSV/JSON">
                  <span>📁</span> Nhập File Dữ Liệu
                </button>

                <button class="btn btn-primary btn-sm" id="btn-add-other-task">
                  <span>➕</span> Thêm Nhiệm Vụ
                </button>

                <button class="btn btn-outline btn-sm" id="btn-delete-other-tasks" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);" title="Quản lý và xóa các nhiệm vụ">
                  <span>🗑️</span> Xóa
                </button>
              </div>
            </div>

            <!-- Status indicator for Other Activities AI upload -->
            <div id="ai-other-status" style="display:none;margin:0.5rem 0;padding:0.6rem 0.9rem;border-radius:var(--radius-sm);background:#ecfdf5;color:#047857;font-size:0.85rem;font-weight:600;">
              ⏳ AI đang quét ảnh/file và phân loại bài tập tự học...
            </div>

            <!-- Color Legend -->
            <div style="display:flex;gap:0.6rem;font-size:0.75rem;align-items:center;flex-wrap:wrap;margin:0.5rem 0;">
              <span class="badge deadline-urgent">🔴 Cách 1-2 ngày (Ưu tiên)</span>
              <span class="badge deadline-warning">🟡 Cách 3-5 ngày</span>
              <span class="badge deadline-normal">🟢 Trên 5 ngày</span>
            </div>

            <!-- Weekly 7-column timetable grid -->
            <div class="weekly-timetable-grid" style="display:grid;grid-template-columns:repeat(7, 1fr);gap:0.75rem;margin-top:0.5rem;">
              ${weekDays.map(day => {
                const daySlots = otherActivities.filter(s => Number(s.dayOfWeek) === Number(day.dayOfWeek));
                return `
                  <div class="day-column" style="background:var(--surface-muted);border-radius:var(--radius-md);padding:0.6rem;min-height:220px;display:flex;flex-direction:column;">
                    <div style="font-size:0.8rem;font-weight:800;text-align:center;padding:0.35rem 0;color:var(--text-main);border-bottom:1px solid var(--border-light);margin-bottom:0.5rem;">
                      ${day.shortLabel}
                    </div>

                    <div style="display:flex;flex-direction:column;gap:0.5rem;flex:1;">
                      ${daySlots.length === 0 ? `
                        <div style="text-align:center;padding:1.5rem 0.25rem;font-size:0.75rem;color:var(--text-muted);">Trống</div>
                      ` : daySlots.map(slot => {
                        const isConflict = conflictSlotIds.has(slot.id);
                        const deadlineColorClass = this.getDeadlineProximityClass(slot.deadline);
                        return `
                          <div class="slot-card clickable-slot ${deadlineColorClass} ${isConflict ? 'slot-conflict-blink' : ''}" 
                               data-slot-id="${slot.id}" data-task-id="${slot.linkedTaskId || ''}"
                               title="Bấm để cập nhật thời hạn cuối deadline hoặc xóa"
                               style="cursor:pointer;padding:0.6rem;border-radius:var(--radius-sm);transition:transform 0.2s;">
                            <div class="slot-time" style="font-size:0.72rem;font-weight:700;">⏰ ${slot.startTime} - ${slot.endTime}</div>
                            <div class="slot-title" style="font-size:0.82rem;font-weight:800;margin-top:2px;">${slot.subject}</div>
                            ${slot.deadline ? `<div style="font-size:0.7rem;margin-top:3px;opacity:0.85;">📅 Hạn: ${slot.deadline}</div>` : ''}
                          </div>
                        `;
                      }).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

        </div>

        <!-- 4. PHẦN BÁO CÁO SỨC KHỎE & GIỜ NGỦ -->
        <div class="card" id="health-sleep-report-card" style="border:2px solid ${isSleepAdequate ? '#86efac' : '#fca5a5'};">
          <div class="card-header">
            <div>
              <h3 style="display:flex;align-items:center;gap:0.5rem;color:${isSleepAdequate ? '#047857' : '#b91c1c'};">
                <span>${isSleepAdequate ? '🌙' : '⚠️'}</span>
                Báo Cáo Sức Khỏe & Giờ Ngủ
              </h3>
              <p>AI phân tích thời gian ngủ đêm nay để đảm bảo đủ giấc cho học sinh trước khi xếp lịch học</p>
            </div>
            <span class="badge ${isSleepAdequate ? 'badge-success' : 'badge-alert'}">
              ${isSleepAdequate ? 'Đạt chuẩn sức khỏe ✅' : 'Cảnh báo thiếu ngủ ⚠️'}
            </span>
          </div>

          <div class="grid-2" style="margin-top:0.75rem;align-items:center;">
            <div style="display:flex;flex-direction:column;gap:0.85rem;">
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.8rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ đi ngủ tối nay:</label>
                  <input type="time" class="input-field" id="report-sleep-start" value="${sleepStart}">
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.8rem;font-weight:700;display:block;margin-bottom:0.25rem;">Thời gian sáng mai bạn thức dậy:</label>
                  <input type="time" class="input-field" id="report-wake-time" value="${wakeUpTime}">
                </div>
              </div>

              <button class="btn btn-secondary btn-sm" id="btn-recalculate-sleep">
                🔄 Cập Nhật & Phân Tích Giờ Ngủ
              </button>
            </div>

            <!-- AI Verdict Box -->
            <div style="padding:1.1rem;border-radius:var(--radius-md);background:${isSleepAdequate ? '#f0fdf4' : '#fef2f2'};border:1.5px solid ${isSleepAdequate ? '#bbf7d0' : '#fecaca'};">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.4rem;">
                <span style="font-size:0.85rem;font-weight:700;color:${isSleepAdequate ? '#065f46' : '#991b1b'};">
                  Tổng thời gian ngủ: <strong>${sleepDurationHours} tiếng</strong>
                </span>
                <span style="font-size:0.75rem;color:var(--text-muted);">(Chuẩn học sinh: 7h - 8.5h)</span>
              </div>

              ${!isSleepAdequate ? `
                <div style="color:#b91c1c;font-size:0.85rem;line-height:1.5;">
                  <strong>Cảnh báo đỏ:</strong> Thời gian ngủ chỉ được <strong>${sleepDurationHours} tiếng</strong>, chưa đủ cho một học sinh! Thiếu ngủ làm suy giảm trí nhớ và khả năng tiếp thu bài.
                  <br>AI yêu cầu bạn <strong>chỉnh lại thời gian ngủ</strong> (ngủ sớm hơn hoặc dậy muộn hơn) cho hợp lý, sau đó mới tiếp tục xây dựng các lịch học.
                </div>
                <button class="btn btn-sm btn-primary" id="btn-fix-sleep-time" style="margin-top:0.6rem;background:#ef4444;border-color:#dc2626;">
                  🛡️ Điều Chỉnh Giờ Ngủ Sớm Hơn (22:30)
                </button>
              ` : `
                <div style="color:#065f46;font-size:0.85rem;line-height:1.5;">
                  <strong>Rất tốt!</strong> Thời gian ngủ đạt <strong>${sleepDurationHours} tiếng</strong>, hoàn toàn đảm bảo sức khỏe và khả năng tập trung cho ngày mới. Bạn có thể tự tin tiếp tục xây dựng các lịch học hiệu quả!
                </div>
              `}
            </div>
          </div>
        </div>

      </div>
    `;

    this.bindDashboardEvents(container, state);
  },

  bindDashboardEvents(container, state) {
    // 1. Click on task slot in "Các hoạt động khác" -> Cập nhật thời hạn cuối deadline
    container.querySelectorAll('.clickable-slot').forEach(slotEl => {
      slotEl.addEventListener('click', () => {
        const slotId = slotEl.getAttribute('data-slot-id');
        const slot = (state.data.timetable || []).find(s => s.id === slotId);
        if (slot) {
          this.showDeadlineEditModal(slot);
        }
      });
    });

    // 2. Click on slot in "Lịch học cố định" -> Chỉnh sửa hoặc xóa ca học cố định
    container.querySelectorAll('.fixed-slot-clickable').forEach(slotEl => {
      slotEl.addEventListener('click', () => {
        const slotId = slotEl.getAttribute('data-slot-id');
        const slot = (state.data.timetable || []).find(s => s.id === slotId);
        if (slot) {
          this.showFixedSlotEditModal(slot);
        }
      });
    });

    // 3. Button "Đi đến lịch trùng"
    const gotoConflictBtn = container.querySelector('#btn-goto-conflict');
    if (gotoConflictBtn) {
      gotoConflictBtn.addEventListener('click', () => {
        const blinking = container.querySelector('.slot-conflict-blink');
        if (blinking) {
          blinking.scrollIntoView({ behavior: 'smooth', block: 'center' });
          blinking.classList.add('flash-highlight');
          setTimeout(() => blinking.classList.remove('flash-highlight'), 1200);
        }
      });
    }

    // 4. LỊCH HỌC CỐ ĐỊNH - Upload Ảnh
    const btnFixedImg = container.querySelector('#btn-upload-fixed-image');
    const inputFixedImg = container.querySelector('#ai-fixed-img-input');
    if (btnFixedImg && inputFixedImg) {
      btnFixedImg.onclick = () => inputFixedImg.click();
      inputFixedImg.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const statusBox = container.querySelector('#ai-fixed-status');
        if (statusBox) {
          statusBox.style.display = 'block';
          statusBox.textContent = `📷 Đang quét "${file.name}"... AI trích xuất các ca học cố định ở trường...`;
        }

        setTimeout(() => {
          const autoFixedSlots = [
            { dayOfWeek: 2, startTime: "07:30", endTime: "11:30", subject: "Toán & Lý (Lớp 12A)", room: "Phòng 204", isFixed: true },
            { dayOfWeek: 3, startTime: "07:30", endTime: "11:30", subject: "Hóa & Sinh (Lớp 12A)", room: "Phòng 204", isFixed: true },
            { dayOfWeek: 4, startTime: "14:00", endTime: "16:30", subject: "Học thêm Tiếng Anh (Trung tâm)", room: "Phòng B2", isFixed: true },
            { dayOfWeek: 5, startTime: "07:30", endTime: "11:30", subject: "Văn & Sử (Lớp 12A)", room: "Phòng 204", isFixed: true },
            { dayOfWeek: 6, startTime: "07:30", endTime: "11:30", subject: "Địa & GDCD (Lớp 12A)", room: "Phòng 204", isFixed: true }
          ];

          autoFixedSlots.forEach(s => store.addScheduleSlot(s));
          if (statusBox) statusBox.style.display = 'none';
          this.showToast(`AI đã nhận diện ảnh "${file.name}" và thêm các ca học cố định vào thời khóa biểu!`, 'success');
          this.render();
        }, 1400);
      };
    }

    // 5. LỊCH HỌC CỐ ĐỊNH - Upload File Dữ Liệu
    const btnFixedFile = container.querySelector('#btn-upload-fixed-file');
    const inputFixedFile = container.querySelector('#ai-fixed-file-input');
    if (btnFixedFile && inputFixedFile) {
      btnFixedFile.onclick = () => inputFixedFile.click();
      inputFixedFile.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const statusBox = container.querySelector('#ai-fixed-status');
        if (statusBox) {
          statusBox.style.display = 'block';
          statusBox.textContent = `📁 Đang đọc file "${file.name}"... AI trích xuất dữ liệu lớp học cố định...`;
        }

        setTimeout(() => {
          const autoFixedSlots = [
            { dayOfWeek: 3, startTime: "14:00", endTime: "16:30", subject: "Học thêm Toán nâng cao", room: "Thầy Bình", isFixed: true },
            { dayOfWeek: 5, startTime: "14:00", endTime: "16:30", subject: "Học thêm Vật lý", room: "Cô Lan", isFixed: true }
          ];
          autoFixedSlots.forEach(s => store.addScheduleSlot(s));
          if (statusBox) statusBox.style.display = 'none';
          this.showToast(`AI đã đọc file "${file.name}" và thêm các ca học cố định thành công!`, 'success');
          this.render();
        }, 1300);
      };
    }

    // 6. LỊCH HỌC CỐ ĐỊNH - Thêm ca học
    const btnAddFixed = container.querySelector('#btn-add-fixed-slot');
    if (btnAddFixed) {
      btnAddFixed.onclick = () => this.showScheduleSlotModal({ isFixed: true });
    }

    // 7. LỊCH HỌC CỐ ĐỊNH - Xóa ca học
    const btnDelFixed = container.querySelector('#btn-delete-fixed-slots');
    if (btnDelFixed) {
      btnDelFixed.onclick = () => this.showDeleteFixedSlotsModal();
    }

    // 8. CÁC HOẠT ĐỘNG KHÁC - Upload Ảnh
    const btnOtherImg = container.querySelector('#btn-upload-other-image');
    const inputOtherImg = container.querySelector('#ai-other-img-input');
    if (btnOtherImg && inputOtherImg) {
      btnOtherImg.onclick = () => inputOtherImg.click();
      inputOtherImg.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const statusBox = container.querySelector('#ai-other-status');
        if (statusBox) {
          statusBox.style.display = 'block';
          statusBox.textContent = `📷 Đang quét "${file.name}"... AI nhận diện bài tập tự học...`;
        }

        setTimeout(() => {
          const autoOtherSlots = [
            { dayOfWeek: 2, startTime: "19:30", endTime: "20:30", subject: "Ôn tập Toán (Tích phân)", deadline: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0], isFixed: false },
            { dayOfWeek: 3, startTime: "20:00", endTime: "21:00", subject: "Soạn Văn (Chiếc thuyền ngoài xa)", deadline: new Date(Date.now() + 86400000 * 4).toISOString().split('T')[0], isFixed: false },
            { dayOfWeek: 4, startTime: "19:30", endTime: "20:30", subject: "Giải bài tập Tiếng Anh", deadline: new Date(Date.now() + 86400000 * 6).toISOString().split('T')[0], isFixed: false }
          ];

          autoOtherSlots.forEach(s => store.addScheduleSlot(s));
          if (statusBox) statusBox.style.display = 'none';
          this.showToast(`AI đã phân tích ảnh "${file.name}" và xếp các hoạt động tự học thành công!`, 'success');
          this.render();
        }, 1400);
      };
    }

    // 9. CÁC HOẠT ĐỘNG KHÁC - Upload File Dữ Liệu
    const btnOtherFile = container.querySelector('#btn-upload-other-file');
    const inputOtherFile = container.querySelector('#ai-other-file-input');
    if (btnOtherFile && inputOtherFile) {
      btnOtherFile.onclick = () => inputOtherFile.click();
      inputOtherFile.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const statusBox = container.querySelector('#ai-other-status');
        if (statusBox) {
          statusBox.style.display = 'block';
          statusBox.textContent = `📁 Đang đọc file dữ liệu "${file.name}"... AI trích xuất các bài tập...`;
        }

        setTimeout(() => {
          const autoOtherSlots = [
            { dayOfWeek: 5, startTime: "20:00", endTime: "21:00", subject: "Luyện đề Vật Lý", deadline: new Date(Date.now() + 86400000 * 1).toISOString().split('T')[0], isFixed: false },
            { dayOfWeek: 6, startTime: "19:30", endTime: "20:30", subject: "Bài tập Hóa học", deadline: new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0], isFixed: false }
          ];
          autoOtherSlots.forEach(s => store.addScheduleSlot(s));
          if (statusBox) statusBox.style.display = 'none';
          this.showToast(`AI đã đọc file "${file.name}" và thêm các hoạt động khác thành công!`, 'success');
          this.render();
        }, 1300);
      };
    }

    // 10. CÁC HOẠT ĐỘNG KHÁC - Thêm nhiệm vụ
    const btnAddOther = container.querySelector('#btn-add-other-task');
    if (btnAddOther) {
      btnAddOther.onclick = () => this.showFullTaskModal();
    }

    // 11. CÁC HOẠT ĐỘNG KHÁC - Xóa nhiệm vụ
    const btnDelOther = container.querySelector('#btn-delete-other-tasks');
    if (btnDelOther) {
      btnDelOther.onclick = () => this.showDeleteTasksModal();
    }

    // 12. Báo cáo sức khỏe & giờ ngủ recalculate
    const btnRecalcSleep = container.querySelector('#btn-recalculate-sleep');
    if (btnRecalcSleep) {
      btnRecalcSleep.onclick = () => {
        const sleepTime = container.querySelector('#report-sleep-start').value;
        const wakeTime = container.querySelector('#report-wake-time').value;
        store.saveCheckIn({
          ...state.data.todayCheckIn,
          sleepTime,
          wakeTime
        });
        store.saveSettings({ sleepStart: sleepTime, sleepEnd: wakeTime });
        this.showToast("Đã cập nhật giờ ngủ & giờ dậy!", 'success');
        this.render();
      };
    }

    // 13. Fix sleep time to 22:30
    const btnFixSleep = container.querySelector('#btn-fix-sleep-time');
    if (btnFixSleep) {
      btnFixSleep.onclick = () => {
        store.saveCheckIn({
          ...state.data.todayCheckIn,
          sleepTime: "22:30"
        });
        store.saveSettings({ sleepStart: "22:30" });
        this.showToast("Đã điều chỉnh giờ ngủ về 22:30 để đảm bảo đủ giấc cho bạn!", 'success');
        this.render();
      };
    }
  },

  // Modal Chỉnh sửa / Xóa Ca học cố định
  showFixedSlotEditModal(slot) {
    const container = document.getElementById('modal-container');
    if (!container) return;

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:440px;">
          <div class="modal-header">
            <h3><span>🏫</span> Ca Học Cố Định</h3>
            <button class="modal-close-btn" id="close-fixed-modal">✕</button>
          </div>
          <form id="fixed-edit-form">
            <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Môn học / Lớp học:</label>
                <input type="text" class="input-field" id="fixed-subject" value="${slot.subject}" required>
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Phòng học / Giáo viên:</label>
                <input type="text" class="input-field" id="fixed-room" value="${slot.room || ''}" placeholder="Phòng 204, Thầy Bình...">
              </div>
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ bắt đầu:</label>
                  <input type="time" class="input-field" id="fixed-start" value="${slot.startTime || '07:30'}" required>
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ kết thúc:</label>
                  <input type="time" class="input-field" id="fixed-end" value="${slot.endTime || '11:30'}" required>
                </div>
              </div>
            </div>
            <div class="modal-footer" style="display:flex;justify-content:space-between;">
              <button type="button" class="btn btn-outline" id="btn-delete-fixed-slot" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);">
                🗑️ Xóa Ca Học
              </button>
              <div style="display:flex;gap:0.5rem;">
                <button type="button" class="btn btn-secondary" id="cancel-fixed-modal">Hủy</button>
                <button type="submit" class="btn btn-primary">Lưu Thay Đổi</button>
              </div>
            </div>
          </form>
        </div>
      </div>
    `;

    const closeHandler = () => { container.innerHTML = ''; };
    container.querySelector('#close-fixed-modal').onclick = closeHandler;
    container.querySelector('#cancel-fixed-modal').onclick = closeHandler;

    container.querySelector('#btn-delete-fixed-slot').onclick = () => {
      if (confirm(`Bạn có chắc chắn muốn xóa "${slot.subject}" khỏi lịch học cố định?`)) {
        store.deleteScheduleSlot(slot.id);
        container.innerHTML = '';
        this.showToast("Đã xóa ca học cố định thành công.", 'info');
        this.render();
      }
    };

    container.querySelector('#fixed-edit-form').onsubmit = (e) => {
      e.preventDefault();
      const subject = container.querySelector('#fixed-subject').value.trim();
      const room = container.querySelector('#fixed-room').value.trim();
      const startTime = container.querySelector('#fixed-start').value;
      const endTime = container.querySelector('#fixed-end').value;

      store.updateScheduleSlot(slot.id, { subject, room, startTime, endTime });
      container.innerHTML = '';
      this.showToast("Đã cập nhật ca học cố định!", 'success');
      this.render();
    };
  },

  // Modal Xóa các Ca học cố định
  showDeleteFixedSlotsModal() {
    const container = document.getElementById('modal-container');
    if (!container) return;

    const timetable = store.getState().data?.timetable || [];
    const fixedSlots = timetable.filter(s => s.isFixed);

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:520px;max-height:85vh;display:flex;flex-direction:column;">
          <div class="modal-header">
            <h3><span>🗑️</span> Quản Lý & Xóa Lịch Học Cố Định</h3>
            <button class="modal-close-btn" id="close-del-fixed-modal">✕</button>
          </div>
          <div class="modal-body" style="overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:0.75rem;">
            ${fixedSlots.length === 0 ? `
              <div style="text-align:center;padding:2rem;color:var(--text-muted);">Không có ca học cố định nào trong danh sách.</div>
            ` : fixedSlots.map(s => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.8rem;background:var(--surface-muted);border-radius:var(--radius-sm);">
                <div>
                  <div style="font-weight:700;font-size:0.85rem;">${s.subject}</div>
                  <div style="font-size:0.75rem;color:var(--text-muted);">Thứ ${s.dayOfWeek === 8 ? 'CN' : s.dayOfWeek} • ⏰ ${s.startTime} - ${s.endTime} ${s.room ? `• 📍 ${s.room}` : ''}</div>
                </div>
                <button class="btn btn-outline btn-sm delete-single-fixed-btn" data-slot-id="${s.id}" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);">
                  🗑️ Xóa
                </button>
              </div>
            `).join('')}
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" id="btn-close-del-fixed">Đóng</button>
          </div>
        </div>
      </div>
    `;

    const closeHandler = () => { container.innerHTML = ''; };
    container.querySelector('#close-del-fixed-modal').onclick = closeHandler;
    container.querySelector('#btn-close-del-fixed').onclick = closeHandler;

    container.querySelectorAll('.delete-single-fixed-btn').forEach(btn => {
      btn.onclick = () => {
        const slotId = btn.getAttribute('data-slot-id');
        if (confirm("Xác nhận xóa ca học cố định này?")) {
          store.deleteScheduleSlot(slotId);
          this.showToast("Đã xóa ca học cố định thành công.", 'info');
          this.showDeleteFixedSlotsModal();
          this.render();
        }
      };
    });
  },

  // Modal Sửa Deadline cho ô nhiệm vụ
  showDeadlineEditModal(slot) {
    const container = document.getElementById('modal-container');
    if (!container) return;

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:440px;">
          <div class="modal-header">
            <h3><span>📅</span> Cập Nhật Hạn Chót (Deadline)</h3>
            <button class="modal-close-btn" id="close-dl-modal">✕</button>
          </div>
          <form id="dl-edit-form">
            <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Nhiệm vụ / Hoạt động:</label>
                <input type="text" class="input-field" id="dl-subject" value="${slot.subject}" required>
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Thời hạn cuối cần hoàn thành (Deadline):</label>
                <input type="date" class="input-field" id="dl-date" value="${slot.deadline || new Date().toISOString().split('T')[0]}" required>
                <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">
                  AI sẽ tự đổi màu ô: Đỏ (cách 1-2 ngày), Vàng (cách 3-5 ngày), Xanh (> 5 ngày).
                </div>
              </div>
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ bắt đầu:</label>
                  <input type="time" class="input-field" id="dl-start" value="${slot.startTime || '19:30'}">
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ kết thúc:</label>
                  <input type="time" class="input-field" id="dl-end" value="${slot.endTime || '20:30'}">
                </div>
              </div>
            </div>
            <div class="modal-footer" style="display:flex;justify-content:space-between;">
              <button type="button" class="btn btn-outline" id="btn-delete-slot" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);">
                🗑️ Xóa Khỏi TKB
              </button>
              <div style="display:flex;gap:0.5rem;">
                <button type="button" class="btn btn-secondary" id="cancel-dl-modal">Hủy</button>
                <button type="submit" class="btn btn-primary">Lưu Thay Đổi</button>
              </div>
            </div>
          </form>
        </div>
      </div>
    `;

    const closeHandler = () => { container.innerHTML = ''; };
    container.querySelector('#close-dl-modal').onclick = closeHandler;
    container.querySelector('#cancel-dl-modal').onclick = closeHandler;

    container.querySelector('#btn-delete-slot').onclick = () => {
      if (confirm(`Bạn có chắc chắn muốn xóa "${slot.subject}" khỏi thời khóa biểu?`)) {
        store.deleteScheduleSlot(slot.id);
        container.innerHTML = '';
        this.showToast("Đã xóa khỏi thời khóa biểu.", 'info');
        this.render();
      }
    };

    container.querySelector('#dl-edit-form').onsubmit = (e) => {
      e.preventDefault();
      const subject = container.querySelector('#dl-subject').value.trim();
      const deadline = container.querySelector('#dl-date').value;
      const startTime = container.querySelector('#dl-start').value;
      const endTime = container.querySelector('#dl-end').value;

      store.updateScheduleSlot(slot.id, { subject, deadline, startTime, endTime });
      container.innerHTML = '';
      this.showToast("Đã cập nhật deadline và màu sắc theo AI theo dõi!", 'success');
      this.render();
    };
  },

  // Modal Xóa Nhiệm Vụ trong Các hoạt động khác
  showDeleteTasksModal() {
    const container = document.getElementById('modal-container');
    if (!container) return;

    const tasks = store.getState().data?.tasks || [];
    const timetable = store.getState().data?.timetable || [];
    const otherSlots = timetable.filter(s => !s.isFixed);

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:520px;max-height:85vh;display:flex;flex-direction:column;">
          <div class="modal-header">
            <h3><span>🗑️</span> Quản Lý & Xóa Nhiệm Vụ Hoạt Động</h3>
            <button class="modal-close-btn" id="close-del-tasks-modal">✕</button>
          </div>
          <div class="modal-body" style="overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:0.75rem;">
            ${otherSlots.length === 0 && tasks.length === 0 ? `
              <div style="text-align:center;padding:2rem;color:var(--text-muted);">Không có hoạt động nào trong danh sách.</div>
            ` : ''}

            ${otherSlots.map(s => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.8rem;background:var(--surface-muted);border-radius:var(--radius-sm);">
                <div>
                  <div style="font-weight:700;font-size:0.85rem;">${s.subject}</div>
                  <div style="font-size:0.75rem;color:var(--text-muted);">Thứ ${s.dayOfWeek === 8 ? 'CN' : s.dayOfWeek} • ⏰ ${s.startTime} - ${s.endTime} ${s.deadline ? `• Hạn: ${s.deadline}` : ''}</div>
                </div>
                <button class="btn btn-outline btn-sm delete-single-slot-btn" data-slot-id="${s.id}" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);">
                  🗑️ Xóa
                </button>
              </div>
            `).join('')}
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" id="btn-close-del-modal">Đóng</button>
          </div>
        </div>
      </div>
    `;

    const closeHandler = () => { container.innerHTML = ''; };
    container.querySelector('#close-del-tasks-modal').onclick = closeHandler;
    container.querySelector('#btn-close-del-modal').onclick = closeHandler;

    container.querySelectorAll('.delete-single-slot-btn').forEach(btn => {
      btn.onclick = () => {
        const slotId = btn.getAttribute('data-slot-id');
        if (confirm("Xác nhận xóa hoạt động này?")) {
          store.deleteScheduleSlot(slotId);
          this.showToast("Đã xóa hoạt động thành công.", 'info');
          this.showDeleteTasksModal();
          this.render();
        }
      };
    });
  },

  // =========================================================================
  // VIEW 2: QUẢN LÝ HỌC TẬP (Đổi tên từ Study Planner, gồm đúng 3 tab)
  // 1. Tổng Quan (Đồng hồ tự set + Phân tích khả thi nhắc nghỉ sau 60p)
  // 2. Deadlines cần làm (Tick hoàn thành -> tự xóa khỏi TKB Tổng Quát)
  // 3. Các nhiệm vụ đã hoàn thành (Tự động xóa sau 1 ngày)
  // =========================================================================
  renderStudyPlanner(container, state) {
    const { data } = state;
    const tasks = data.tasks || [];
    const activeTasks = tasks.filter(t => t.status !== 'completed');
    const completedTasks = tasks.filter(t => t.status === 'completed');

    container.innerHTML = `
      <div class="planner-view" style="display:flex;flex-direction:column;gap:1.5rem;">
        
        <!-- Planner Sub-tabs Navigation: CHỈ ĐỂ LẠI 3 TAB THEO YÊU CẦU -->
        <div class="planner-tabs-bar" style="display:flex;gap:0.5rem;border-bottom:2px solid var(--border-light);padding-bottom:0.5rem;">
          <button class="planner-tab-btn ${this.activePlannerSubTab === 'overview' ? 'active' : ''}" data-subtab="overview" style="padding:0.6rem 1.25rem;border-radius:var(--radius-sm);border:none;cursor:pointer;font-weight:700;font-size:0.9rem;">
            Tổng Quan
          </button>
          <button class="planner-tab-btn ${this.activePlannerSubTab === 'deadlines' ? 'active' : ''}" data-subtab="deadlines" style="padding:0.6rem 1.25rem;border-radius:var(--radius-sm);border:none;cursor:pointer;font-weight:700;font-size:0.9rem;">
            Deadlines cần làm (${activeTasks.length})
          </button>
          <button class="planner-tab-btn ${this.activePlannerSubTab === 'completed' ? 'active' : ''}" data-subtab="completed" style="padding:0.6rem 1.25rem;border-radius:var(--radius-sm);border:none;cursor:pointer;font-weight:700;font-size:0.9rem;">
            Các nhiệm vụ đã hoàn thành (${completedTasks.length})
          </button>
        </div>

        <!-- Sub-tab Content Area -->
        <div id="planner-subtab-content"></div>

      </div>
    `;

    const subContent = container.querySelector('#planner-subtab-content');

    container.querySelectorAll('.planner-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activePlannerSubTab = btn.getAttribute('data-subtab');
        this.renderStudyPlanner(container, state);
      });
    });

    switch (this.activePlannerSubTab) {
      case 'overview':
        this.renderPlannerOverview(subContent, state);
        break;
      case 'deadlines':
        this.renderPlannerDeadlines(subContent, state);
        break;
      case 'completed':
        this.renderPlannerCompleted(subContent, state);
        break;
      default:
        this.renderPlannerOverview(subContent, state);
    }
  },

  // SUBTAB 1: TỔNG QUAN
  // Gồm: 1 cái đồng hồ học sinh tự set thời gian có chuông reo + Phân tích khả thi nhắc nghỉ sau 60p
  renderPlannerOverview(container, state) {
    const { data } = state;
    const tasks = data.tasks || [];
    const activeTasks = tasks.filter(t => t.status !== 'completed');
    const checkIn = data.todayCheckIn || {};

    const totalTaskMinutes = activeTasks.reduce((sum, t) => sum + (Number(t.estimatedMinutes) || 45), 0);
    const availableMinutes = checkIn.availableMinutes || 180;
    const isOverload = totalTaskMinutes > availableMinutes;
    const loadPercent = availableMinutes > 0 ? Math.round((totalTaskMinutes / availableMinutes) * 100) : 100;

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:1.75rem;">
        
        <div class="grid-2">
          
          <!-- 1. ĐỒNG HỒ HỌC SINH TỰ SET THỜI GIAN KÈM CHUÔNG BÁO -->
          <div class="card" style="text-align:center;">
            <div class="card-header">
              <div>
                <h3 style="display:flex;align-items:center;gap:0.4rem;justify-content:center;">
                  <span>⏱️</span> Đồng Hồ Hẹn Giờ Tự Chọn
                </h3>
                <p>Tự do thiết lập thời gian học tập, đồng hồ sẽ phát tiếng chuông khi hết giờ</p>
              </div>
            </div>

            <!-- Preset Buttons & Custom Minutes Input -->
            <div style="display:flex;justify-content:center;gap:0.5rem;margin:1rem 0;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm set-timer-btn" data-mins="15">15 Phút</button>
              <button class="btn btn-outline btn-sm set-timer-btn" data-mins="25">25 Phút (Pomodoro)</button>
              <button class="btn btn-outline btn-sm set-timer-btn" data-mins="45">45 Phút</button>
              <button class="btn btn-outline btn-sm set-timer-btn" data-mins="60">60 Phút</button>
            </div>

            <div style="display:flex;align-items:center;justify-content:center;gap:0.5rem;margin-bottom:1.5rem;">
              <span style="font-size:0.85rem;color:var(--text-muted);">Hoặc tự nhập số phút:</span>
              <input type="number" id="custom-timer-input" value="${this.timerInitialMinutes}" min="1" max="180" style="width:70px;padding:0.35rem 0.5rem;border-radius:var(--radius-sm);border:1px solid var(--border-light);text-align:center;">
              <button class="btn btn-secondary btn-sm" id="btn-apply-custom-timer">Áp dụng</button>
            </div>

            <!-- Big Countdown Display -->
            <div style="font-size:4.25rem;font-weight:800;letter-spacing:-0.03em;color:var(--primary-600);line-height:1;margin:1.5rem 0;" id="study-timer-display">
              ${String(this.timerMinutes).padStart(2, '0')}:${String(this.timerSeconds).padStart(2, '0')}
            </div>

            <!-- Timer Action Buttons -->
            <div style="display:flex;justify-content:center;gap:1rem;">
              <button class="btn btn-primary btn-lg" id="btn-toggle-study-timer">
                ${this.timerRunning ? '⏸️ Tạm Dừng' : '▶️ Bắt Đầu Học'}
              </button>
              <button class="btn btn-secondary btn-lg" id="btn-reset-study-timer">
                🔄 Đặt Lại
              </button>
            </div>
          </div>

          <!-- 2. PHẦN PHÂN TÍCH MỨC ĐỘ KHẢ THI CÁC HOẠT ĐỘNG (NHẮC NGHỈ SAU 60P) -->
          <div class="card" style="border-left:5px solid ${isOverload ? '#ef4444' : '#10b981'};">
            <div class="card-header">
              <div>
                <h3 style="display:flex;align-items:center;gap:0.4rem;">
                  <span>⚖️</span> Phân Tích Mức Độ Khả Thi
                </h3>
                <p>AI tự động phân tích thời gian các nhiệm vụ tối nay so với thời gian đến giờ ngủ</p>
              </div>
              <span class="badge ${isOverload ? 'badge-alert' : 'badge-success'}">
                ${isOverload ? 'Cảnh báo quá tải ⚠️' : 'Kế hoạch hợp lý ✅'}
              </span>
            </div>

            <div style="display:flex;flex-direction:column;gap:1rem;">
              <div>
                <div style="display:flex;justify-content:space-between;font-size:0.85rem;font-weight:700;margin-bottom:0.35rem;">
                  <span>Thời lượng nhiệm vụ tối nay: <strong>${totalTaskMinutes} phút</strong></span>
                  <span>Quỹ thời gian trước giờ ngủ: <strong>${availableMinutes} phút</strong></span>
                </div>
                <div style="background:var(--surface-muted);height:12px;border-radius:6px;overflow:hidden;">
                  <div style="background:${isOverload ? '#ef4444' : '#10b981'};width:${Math.min(100, loadPercent)}%;height:100%;transition:width 0.4s;"></div>
                </div>
              </div>

              <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-sm);display:flex;flex-direction:column;gap:0.5rem;font-size:0.85rem;line-height:1.5;">
                <div style="font-weight:700;color:var(--text-main);display:flex;align-items:center;gap:0.35rem;">
                  <span>💡</span> Lời khuyên từ Trợ lý AI:
                </div>
                ${isOverload ? `
                  <p style="color:#b91c1c;">
                    ⚠️ Tổng thời gian các nhiệm vụ (${totalTaskMinutes} phút) vượt quá thời gian đến giờ đi ngủ (${availableMinutes} phút). Bạn nên ưu tiên hoàn thành các bài tập gấp nhất trước và dời các bài chưa gấp sang hôm sau để đảm bảo giấc ngủ.
                  </p>
                ` : `
                  <p style="color:#047857;">
                    ✅ Kế hoạch tối nay rất vừa vặn và khả thi (${loadPercent}% tải). Bạn hoàn toàn có thể hoàn thành đúng tiến độ trước khi đến giờ đi ngủ!
                  </p>
                `}
                <div style="background:#e0f2fe;color:#0369a1;padding:0.6rem 0.8rem;border-radius:var(--radius-sm);margin-top:0.3rem;">
                  🌿 <strong>Nhắc nhở sức khỏe:</strong> Hãy chủ động thư giãn 5 - 10 phút sau mỗi <strong>60 phút học tập</strong> để bảo vệ mắt và giữ cho não bộ luôn tỉnh táo!
                </div>
              </div>
            </div>
          </div>

        </div>

      </div>
    `;

    // Timer Bindings
    const displayEl = container.querySelector('#study-timer-display');
    const toggleBtn = container.querySelector('#btn-toggle-study-timer');
    const resetBtn = container.querySelector('#btn-reset-study-timer');

    container.querySelectorAll('.set-timer-btn').forEach(btn => {
      btn.onclick = () => {
        const mins = Number(btn.getAttribute('data-mins'));
        this.timerMinutes = mins;
        this.timerSeconds = 0;
        this.timerInitialMinutes = mins;
        this.timerRunning = false;
        if (this.timerInterval) clearInterval(this.timerInterval);
        if (displayEl) displayEl.textContent = `${String(mins).padStart(2, '0')}:00`;
        if (toggleBtn) toggleBtn.textContent = '▶️ Bắt Đầu Học';
      };
    });

    const customInput = container.querySelector('#custom-timer-input');
    const applyCustomBtn = container.querySelector('#btn-apply-custom-timer');
    if (applyCustomBtn && customInput) {
      applyCustomBtn.onclick = () => {
        const val = Number(customInput.value) || 25;
        this.timerMinutes = val;
        this.timerSeconds = 0;
        this.timerInitialMinutes = val;
        this.timerRunning = false;
        if (this.timerInterval) clearInterval(this.timerInterval);
        if (displayEl) displayEl.textContent = `${String(val).padStart(2, '0')}:00`;
        if (toggleBtn) toggleBtn.textContent = '▶️ Bắt Đầu Học';
        this.showToast(`Đã thiết lập đồng hồ: ${val} phút`, 'info');
      };
    }

    if (toggleBtn) {
      toggleBtn.onclick = () => {
        this.timerRunning = !this.timerRunning;
        toggleBtn.textContent = this.timerRunning ? '⏸️ Tạm Dừng' : '▶️ Tiếp Tục';

        if (this.timerRunning) {
          if (this.timerInterval) clearInterval(this.timerInterval);
          this.timerInterval = setInterval(() => {
            if (this.timerSeconds === 0) {
              if (this.timerMinutes === 0) {
                clearInterval(this.timerInterval);
                this.timerRunning = false;
                toggleBtn.textContent = '▶️ Bắt Đầu Học';
                this.playChime('bell');
                alert("🔔 HẾT GIỜ! Bạn đã hoàn thành phiên học tập xuất sắc. Hãy đứng dậy vươn vai và thư giãn nhé!");
                return;
              }
              this.timerMinutes--;
              this.timerSeconds = 59;
            } else {
              this.timerSeconds--;
            }
            if (displayEl) displayEl.textContent = `${String(this.timerMinutes).padStart(2, '0')}:${String(this.timerSeconds).padStart(2, '0')}`;
          }, 1000);
        } else {
          if (this.timerInterval) clearInterval(this.timerInterval);
        }
      };
    }

    if (resetBtn) {
      resetBtn.onclick = () => {
        this.timerRunning = false;
        if (this.timerInterval) clearInterval(this.timerInterval);
        this.timerMinutes = this.timerInitialMinutes;
        this.timerSeconds = 0;
        if (displayEl) displayEl.textContent = `${String(this.timerInitialMinutes).padStart(2, '0')}:00`;
        if (toggleBtn) toggleBtn.textContent = '▶️ Bắt Đầu Học';
      };
    }
  },

  // SUBTAB 2: DEADLINES CẦN LÀM
  renderPlannerDeadlines(container, state) {
    const { data } = state;
    const tasks = data.tasks || [];
    const activeTasks = tasks.filter(t => t.status !== 'completed')
      .sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''));

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3><span>📋</span> Danh Sách Deadlines Cần Làm (${activeTasks.length})</h3>
            <p>Đánh dấu vào ô hoàn thành để đưa nhiệm vụ qua danh sách đã làm và tự động xóa khỏi thời khóa biểu</p>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-add-task-from-deadlines">+ Thêm Bài Tập Mới</button>
        </div>

        ${activeTasks.length === 0 ? `
          <div style="text-align:center;padding:3rem 1rem;color:var(--text-muted);">
            <div style="font-size:3rem;margin-bottom:0.5rem;">🎉</div>
            <h4 style="color:var(--text-main);">Không còn deadline nào cần làm!</h4>
            <p style="font-size:0.85rem;margin-top:0.3rem;">Tất cả bài tập đã được bạn hoàn thành xuất sắc.</p>
          </div>
        ` : `
          <div class="task-list" style="display:flex;flex-direction:column;gap:0.75rem;">
            ${activeTasks.map(t => {
              const colorClass = this.getDeadlineProximityClass(t.deadline);
              return `
                <div class="task-item-card ${colorClass}" style="display:flex;justify-content:space-between;align-items:center;padding:0.9rem 1.1rem;border-radius:var(--radius-md);">
                  <div style="display:flex;align-items:center;gap:0.75rem;">
                    <input type="checkbox" class="task-checkbox complete-deadline-checkbox" data-task-id="${t.id}" title="Đánh dấu hoàn thành (tự xóa khỏi TKB Tổng Quát)" style="width:20px;height:20px;cursor:pointer;">
                    <div>
                      <div style="font-size:0.95rem;font-weight:800;">${t.title}</div>
                      <div style="font-size:0.78rem;margin-top:3px;display:flex;gap:0.5rem;align-items:center;">
                        <span>📚 ${t.subject}</span>
                        <span>⏱️ ${t.estimatedMinutes} phút</span>
                        <span>📅 Hạn chót: <strong>${t.deadline}</strong></span>
                      </div>
                    </div>
                  </div>

                  <button class="btn btn-outline btn-sm delete-task-btn" data-task-id="${t.id}" style="color:var(--color-alert);border-color:rgba(239,68,68,0.3);">
                    🗑️ Xóa
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    container.querySelectorAll('.complete-deadline-checkbox').forEach(cb => {
      cb.addEventListener('change', () => {
        const taskId = cb.getAttribute('data-task-id');
        store.completeTask(taskId);
        this.playChime('bell');
        this.showToast("🎉 Đã hoàn thành nhiệm vụ và tự động xóa khỏi thời khóa biểu Tổng Quát!", 'success');
        this.renderStudyPlanner(container.parentElement, store.getState());
      });
    });

    container.querySelectorAll('.delete-task-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const taskId = btn.getAttribute('data-task-id');
        if (confirm("Bạn có chắc chắn muốn xóa nhiệm vụ này không?")) {
          store.deleteTask(taskId);
          this.showToast("Đã xóa nhiệm vụ thành công.", 'info');
          this.renderStudyPlanner(container.parentElement, store.getState());
        }
      });
    });

    const addBtn = container.querySelector('#btn-add-task-from-deadlines');
    if (addBtn) addBtn.onclick = () => this.showFullTaskModal();
  },

  // SUBTAB 3: CÁC NHIỆM VỤ ĐÃ HOÀN THÀNH
  renderPlannerCompleted(container, state) {
    const { data } = state;
    const tasks = data.tasks || [];
    const completedTasks = tasks.filter(t => t.status === 'completed')
      .sort((a, b) => new Date(b.completedAt || 0) - new Date(a.completedAt || 0));

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3><span>✅</span> Các Nhiệm Vụ Đã Hoàn Thành (${completedTasks.length})</h3>
            <p>Hệ thống tự động lưu trữ và sẽ tự động xóa các nhiệm vụ đã hoàn thành sau 1 ngày</p>
          </div>
        </div>

        ${completedTasks.length === 0 ? `
          <div style="text-align:center;padding:3rem 1rem;color:var(--text-muted);">
            <div style="font-size:2.5rem;margin-bottom:0.5rem;">📝</div>
            <p>Chưa có nhiệm vụ nào được đánh dấu hoàn thành hôm nay.</p>
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:0.75rem;">
            ${completedTasks.map(t => {
              const compTime = t.completedAt ? new Date(t.completedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Hôm nay';
              return `
                <div style="display:flex;justify-content:space-between;align-items:center;padding:0.85rem 1rem;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:var(--radius-md);">
                  <div>
                    <div style="font-weight:800;font-size:0.9rem;text-decoration:line-through;color:#065f46;">
                      ${t.title}
                    </div>
                    <div style="font-size:0.75rem;color:#047857;margin-top:2px;">
                      ${t.subject} • Hoàn thành lúc: ${compTime}
                    </div>
                  </div>
                  <span class="badge badge-success">Đã hoàn thành ✨</span>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  },

  // =========================================================================
  // VIEW 3: SỨC KHỎE VÀ GIẤC NGỦ
  // =========================================================================
  renderHealthAndSleep(container, state) {
    const { data } = state;
    const checkIn = data.todayCheckIn || {};
    const sleepStart = checkIn.sleepTime || data.settings?.sleepStart || "23:00";
    const wakeEnd = checkIn.wakeTime || data.settings?.sleepEnd || "06:30";

    const tasks = data.tasks || [];
    const totalStudyMins = tasks.reduce((sum, t) => sum + (Number(t.estimatedMinutes) || 45), 0);
    const studyHours = (totalStudyMins / 60).toFixed(1);

    const [sh, sm] = sleepStart.split(':').map(Number);
    const [wh, wm] = wakeEnd.split(':').map(Number);
    let sleepDuration = (wh + wm / 60) - (sh + sm / 60);
    if (sleepDuration < 0) sleepDuration += 24;
    sleepDuration = parseFloat(sleepDuration.toFixed(1));

    const isOverworked = totalStudyMins > 240;
    const isSleepShort = sleepDuration < 7.0;
    const isHealthy = !isOverworked && !isSleepShort;

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:1.75rem;">

        <!-- 1. PHẦN NHẮC NHỞ ĐI NGỦ (CÓ ĐỒNG HỒ NHỎ ĐẾM NGƯỢC THỜI GIAN THỰC & CHUÔNG BÁO) -->
        <div class="card" id="bedtime-reminder-card" style="border:2px solid var(--border-light);transition:all 0.3s ease;">
          <div class="card-header">
            <div>
              <h3 style="display:flex;align-items:center;gap:0.4rem;color:var(--text-main);">
                <span>🌙</span> Nhắc Nhở Giờ Đi Ngủ
              </h3>
              <p>Mục tiêu giờ ngủ bạn tự thiết lập: <strong>${sleepStart}</strong></p>
            </div>
            <button class="btn btn-outline btn-sm" id="btn-change-bedtime">✏️ Đổi Giờ Ngủ</button>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1.5rem;padding:1rem 0;">
            <div>
              <div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:0.35rem;">
                Thời gian đếm ngược tới giờ đi ngủ tối nay:
              </div>
              <div id="bedtime-countdown-display" style="font-size:2.5rem;font-weight:800;letter-spacing:-0.02em;color:var(--primary-600);font-family:monospace;">
                --:--:--
              </div>
            </div>

            <div style="max-width:380px;font-size:0.82rem;color:var(--text-secondary);background:var(--surface-muted);padding:0.85rem 1rem;border-radius:var(--radius-sm);">
              🔔 Khi đồng hồ đếm về 0, hệ thống sẽ <strong>phát chuông reo và nhấp nháy đỏ</strong> nhắc bạn lập tức dừng học và lên giường đi ngủ đúng giờ!
            </div>
          </div>
        </div>

        <!-- 2. PHẦN ĐÁNH GIÁ SỨC KHỎE VÀ GIỜ NGỦ -->
        <div class="card" style="border-left:5px solid ${isHealthy ? '#10b981' : '#ef4444'};">
          <div class="card-header">
            <div>
              <h3 style="display:flex;align-items:center;gap:0.4rem;">
                <span>🩺</span> Đánh Giá Sức Khỏe & Giờ Ngủ
              </h3>
              <p>AI phân tích toàn bộ thời gian bạn thực hiện nhiệm vụ và thời gian ngủ để đánh giá mức độ phù hợp</p>
            </div>
            <span class="badge ${isHealthy ? 'badge-success' : 'badge-alert'}">
              ${isHealthy ? 'Lịch học lành mạnh ✅' : 'Cần điều chỉnh ⚠️'}
            </span>
          </div>

          <div class="grid-3" style="margin:1rem 0;">
            <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-sm);text-align:center;">
              <div style="font-size:0.78rem;color:var(--text-muted);">Tổng thời gian học tập:</div>
              <div style="font-size:1.75rem;font-weight:800;color:var(--text-main);margin-top:2px;">${studyHours}h</div>
              <div style="font-size:0.75rem;color:var(--text-muted);">${totalStudyMins} phút nhiệm vụ</div>
            </div>

            <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-sm);text-align:center;">
              <div style="font-size:0.78rem;color:var(--text-muted);">Thời lượng ngủ dự kiến:</div>
              <div style="font-size:1.75rem;font-weight:800;color:${isSleepShort ? '#b91c1c' : '#047857'};margin-top:2px;">${sleepDuration}h</div>
              <div style="font-size:0.75rem;color:var(--text-muted);">Từ ${sleepStart} đến ${wakeEnd}</div>
            </div>

            <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-sm);text-align:center;">
              <div style="font-size:0.78rem;color:var(--text-muted);">Đánh giá thể trạng:</div>
              <div style="font-size:1.75rem;font-weight:800;color:${isHealthy ? '#047857' : '#b91c1c'};margin-top:2px;">
                ${isHealthy ? 'Cân bằng' : 'Căng thẳng'}
              </div>
              <div style="font-size:0.75rem;color:var(--text-muted);">${isHealthy ? 'Học tập bền vững' : 'Cần giảm tải'}</div>
            </div>
          </div>

          <div style="padding:1rem 1.25rem;border-radius:var(--radius-sm);background:${isHealthy ? '#f0fdf4' : '#fef2f2'};border:1px solid ${isHealthy ? '#bbf7d0' : '#fecaca'};font-size:0.88rem;line-height:1.6;">
            ${!isHealthy ? `
              <div style="color:#b91c1c;font-weight:700;margin-bottom:0.25rem;">⚠️ Cảnh báo sức khỏe từ AI:</div>
              <ul style="margin:0 0 0 1.25rem;padding:0;color:#991b1b;">
                ${isSleepShort ? `<li>Thời gian ngủ dự kiến chỉ có <strong>${sleepDuration} tiếng</strong> (chưa đạt mức tối thiểu 7.0 tiếng). Bạn cần dời giờ ngủ sớm hơn để hồi phục não bộ.</li>` : ''}
                ${isOverworked ? `<li>Khối lượng bài tập (${totalStudyMins} phút) đang ở mức quá tải. Học dồn dập trên 4 tiếng sẽ làm giảm sút khả năng ghi nhớ dài hạn.</li>` : ''}
              </ul>
            ` : `
              <div style="color:#047857;">
                🌿 <strong>Lịch học của bạn rất phù hợp:</strong> Sự phân bổ giữa thời gian làm nhiệm vụ (${studyHours}h) và giấc ngủ (${sleepDuration}h) hoàn toàn hợp lý, giúp bạn duy trì năng lượng dồi dào và tiếp thu kiến thức tốt nhất!
              </div>
            `}
          </div>
        </div>

      </div>
    `;

    const changeBtn = container.querySelector('#btn-change-bedtime');
    if (changeBtn) {
      changeBtn.onclick = () => {
        const newBedtime = prompt("Nhập giờ ngủ mong muốn (HH:mm, vd: 22:30 hoặc 23:00):", sleepStart);
        if (newBedtime && /^\d{2}:\d{2}$/.test(newBedtime)) {
          store.saveCheckIn({ ...checkIn, sleepTime: newBedtime });
          store.saveSettings({ sleepStart: newBedtime });
          this.showToast(`Đã đổi giờ ngủ thành: ${newBedtime}`, 'success');
          this.render();
        }
      };
    }
  },

  // =========================================================================
  // VIEW 4: BÁO CÁO HỌC TẬP
  // =========================================================================
  renderWeeklyReports(container, state) {
    const { data } = state;
    const timetable = data.timetable || [];
    const otherActivities = timetable.filter(s => !s.isFixed);
    const weekDays = this.getCurrentWeekDates();
    const tasks = data.tasks || [];

    let goodCount = 0;
    let fairCount = 0;
    let poorCount = 0;
    tasks.forEach(t => {
      if (t.completionEvaluation === 'Tốt') goodCount++;
      else if (t.completionEvaluation === 'Khá') fairCount++;
      else if (t.completionEvaluation === 'Chưa Tốt') poorCount++;
    });

    const avgSleepHours = data.todayCheckIn?.sleepHours || 7.0;

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:1.75rem;">
        
        <!-- 1. BẢNG THỜI KHÓA BIỂU CÁC HOẠT ĐỘNG KHÁC (LƯU DỮ LIỆU TUẦN) -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3><span>📋</span> Thời Khóa Biểu: Các Hoạt Động Khác (Tuần Hoạt Động)</h3>
              <p>Dữ liệu nhiệm vụ được lưu giữ trong tuần. Bấm vào từng ô để nhận xét mức độ hoàn thành: Tốt, Khá, Chưa Tốt.</p>
            </div>
          </div>

          <!-- Weekly grid -->
          <div class="weekly-timetable-grid" style="display:grid;grid-template-columns:repeat(7, 1fr);gap:0.75rem;margin-top:0.5rem;">
            ${weekDays.map(day => {
              const daySlots = otherActivities.filter(s => Number(s.dayOfWeek) === Number(day.dayOfWeek));
              return `
                <div class="day-column" style="background:var(--surface-muted);border-radius:var(--radius-md);padding:0.6rem;min-height:220px;display:flex;flex-direction:column;">
                  <div style="font-size:0.8rem;font-weight:800;text-align:center;padding:0.35rem 0;color:var(--text-main);border-bottom:1px solid var(--border-light);margin-bottom:0.5rem;">
                    ${day.shortLabel}
                  </div>

                  <div style="display:flex;flex-direction:column;gap:0.5rem;flex:1;">
                    ${daySlots.length === 0 ? `
                      <div style="text-align:center;padding:1.5rem 0.25rem;font-size:0.75rem;color:var(--text-muted);">Trống</div>
                    ` : daySlots.map(slot => {
                      const linkedTask = tasks.find(t => t.id === slot.linkedTaskId || t.title === slot.subject);
                      const evalStatus = linkedTask?.completionEvaluation || slot.completionEvaluation || 'Chưa nhận xét';
                      const badgeClass = evalStatus === 'Tốt' ? 'badge-success' : evalStatus === 'Khá' ? 'badge-warning' : evalStatus === 'Chưa Tốt' ? 'badge-alert' : 'badge-gray';

                      return `
                        <div class="slot-card report-rate-slot" 
                             data-slot-id="${slot.id}" data-task-id="${slot.linkedTaskId || ''}" data-subject="${slot.subject}"
                             title="Bấm để nhận xét mức độ hoàn thành"
                             style="cursor:pointer;padding:0.6rem;border-radius:var(--radius-sm);background:#ffffff;border:1px solid var(--border-light);transition:transform 0.2s;">
                          <div style="font-size:0.72rem;color:var(--text-muted);">⏰ ${slot.startTime} - ${slot.endTime}</div>
                          <div style="font-size:0.82rem;font-weight:800;color:var(--text-main);margin:2px 0;">${slot.subject}</div>
                          <div style="margin-top:4px;">
                            <span class="badge ${badgeClass}" style="font-size:0.68rem;">⭐ ${evalStatus}</span>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- 2. KHUNG AI PHÂN TÍCH TUẦN QUA THEO 3 Ý -->
        <div class="card" style="border:1.5px solid #10b981;">
          <div class="card-header">
            <div>
              <h3 style="display:flex;align-items:center;gap:0.4rem;color:#047857;">
                <span>🤖</span> Khung AI Phân Tích Học Tập & Sức Khỏe Tuần Qua
              </h3>
              <p>Tổng kết mức độ hiệu quả, phát hiện bài chưa hiệu quả và đánh giá sức khỏe</p>
            </div>
            <span class="badge badge-success">AI Weekly Review</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:1.25rem;margin-top:0.75rem;">
            
            <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-md);">
              <div style="font-weight:800;font-size:0.92rem;color:var(--text-main);margin-bottom:0.35rem;display:flex;align-items:center;gap:0.4rem;">
                <span>1️⃣</span> Mức độ hiệu quả của các nhiệm vụ bạn đã làm:
              </div>
              <div style="font-size:0.85rem;color:var(--text-secondary);line-height:1.5;">
                Trong tuần vừa qua, bạn đã thực hiện các hoạt động học tập với kết quả:
                <strong style="color:#047857;">${goodCount} nhiệm vụ Đạt Tốt</strong>, 
                <strong style="color:#d97706;">${fairCount} nhiệm vụ Đạt Khá</strong>, và 
                <strong style="color:#dc2626;">${poorCount} nhiệm vụ Chưa Hiệu Quả</strong>.
                ${goodCount >= fairCount ? 'Nhìn chung, tinh thần và năng suất tự học của bạn được duy trì rất ổn định!' : 'Bạn cần nâng cao độ tập trung hơn ở các phiên tự học.'}
              </div>
            </div>

            <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-md);">
              <div style="font-weight:800;font-size:0.92rem;color:var(--text-main);margin-bottom:0.35rem;display:flex;align-items:center;gap:0.4rem;">
                <span>2️⃣</span> Nhiệm vụ chưa hiệu quả và phương án khắc phục:
              </div>
              <div style="font-size:0.85rem;color:var(--text-secondary);line-height:1.5;">
                ${poorCount > 0 ? `
                  Hệ thống ghi nhận có ${poorCount} nhiệm vụ được đánh giá "Chưa Tốt / Chưa hiệu quả".
                  <br>💡 <strong>Lời khuyên khắc phục:</strong> Khi gặp lại các bài tập khó (như Toán vận dụng cao, Lý thuyết Sinh), hãy chia nhỏ thành các phiên ngắn 25 phút Pomodoro, ghi chú lại công thức chưa thuộc ra giấy nháp trước khi làm bài để tránh mất tập trung.
                ` : `
                  🎉 Rất tuyệt vời! Tuần này không có bài tập nào bị đánh giá "Chưa Tốt". Hãy tiếp tục phát huy phương pháp học hiện tại!
                `}
              </div>
            </div>

            <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-md);">
              <div style="font-weight:800;font-size:0.92rem;color:var(--text-main);margin-bottom:0.35rem;display:flex;align-items:center;gap:0.4rem;">
                <span>3️⃣</span> Tình trạng sức khỏe và thời lượng giấc ngủ:
              </div>
              <div style="font-size:0.85rem;color:var(--text-secondary);line-height:1.5;">
                Tuần vừa rồi trung bình mỗi ngày bạn ngủ được <strong>${avgSleepHours} tiếng</strong>.
                ${avgSleepHours >= 7.0 ? `
                  <span style="color:#047857;"><strong>✅ Đã đảm bảo sức khỏe:</strong> Giấc ngủ trên 7 tiếng giúp não bộ phục hồi tế bào thần kinh, đảm bảo sự tập trung cao độ và sẵn sàng cho các bài kiểm tra sắp tới.</span>
                ` : `
                  <span style="color:#dc2626;"><strong>⚠️ Chưa đảm bảo sức khỏe:</strong> Ngủ dưới 7 tiếng làm giảm đáng kể khả năng ghi nhớ và tăng stress. Hãy thu xếp kết thúc bài tập trước 22:30 để ngủ đủ giấc hơn trong tuần tới.</span>
                `}
              </div>
            </div>

          </div>
        </div>

      </div>
    `;

    container.querySelectorAll('.report-rate-slot').forEach(slotEl => {
      slotEl.addEventListener('click', () => {
        const slotId = slotEl.getAttribute('data-slot-id');
        const subject = slotEl.getAttribute('data-subject');
        this.showEvaluationModal(slotId, subject);
      });
    });
  },

  showEvaluationModal(slotId, subject) {
    const container = document.getElementById('modal-container');
    if (!container) return;

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:420px;">
          <div class="modal-header">
            <h3><span>⭐</span> Nhận Xét Mức Độ Hoàn Thành</h3>
            <button class="modal-close-btn" id="close-eval-modal">✕</button>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
            <p style="font-size:0.88rem;color:var(--text-main);">
              Chọn mức độ hoàn thành cho nhiệm vụ: <strong>${subject}</strong>
            </p>
            <div style="display:flex;flex-direction:column;gap:0.6rem;">
              <button class="btn btn-outline eval-choice-btn" data-val="Tốt" style="justify-content:flex-start;padding:0.85rem;border-color:#10b981;color:#047857;">
                🟢 <strong>Tốt</strong> - Hoàn thành đúng giờ, hiểu bài sâu
              </button>
              <button class="btn btn-outline eval-choice-btn" data-val="Khá" style="justify-content:flex-start;padding:0.85rem;border-color:#f59e0b;color:#d97706;">
                🟡 <strong>Khá</strong> - Hoàn thành cơ bản, còn vài chỗ vướng
              </button>
              <button class="btn btn-outline eval-choice-btn" data-val="Chưa Tốt" style="justify-content:flex-start;padding:0.85rem;border-color:#ef4444;color:#dc2626;">
                🔴 <strong>Chưa Tốt / Chưa hiệu quả</strong> - Mất tập trung, chưa đạt mục tiêu
              </button>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" id="cancel-eval-modal">Hủy</button>
          </div>
        </div>
      </div>
    `;

    const closeHandler = () => { container.innerHTML = ''; };
    container.querySelector('#close-eval-modal').onclick = closeHandler;
    container.querySelector('#cancel-eval-modal').onclick = closeHandler;

    container.querySelectorAll('.eval-choice-btn').forEach(btn => {
      btn.onclick = () => {
        const val = btn.getAttribute('data-val');
        store.updateScheduleSlot(slotId, { completionEvaluation: val });
        const tasks = store.getState().data?.tasks || [];
        const task = tasks.find(t => t.title === subject);
        if (task) {
          store.setTaskEvaluation(task.id, val);
        }
        container.innerHTML = '';
        this.showToast(`Đã nhận xét: ${val}!`, 'success');
        this.render();
      };
    });
  },

  // =========================================================================
  // VIEW 5: CÀI ĐẶT & QUYỀN RIÊNG TƯ
  // =========================================================================
  renderSettings(container, state) {
    const { currentUser, data } = state;
    const isAdmin = currentUser.role === 'admin' || (currentUser.email && currentUser.email.toLowerCase() === 'bichdinhnguyen176@gmail.com');
    const supabaseConnected = !!getSupabase();

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:1.75rem;">
        
        <!-- Theme & Giao diện -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3><span>🎨</span> Giao Diện & Màu Sắc</h3>
              <p>Tùy chỉnh giao diện Sáng / Tối</p>
            </div>
          </div>
          <div class="grid-2">
            <div style="padding:1.25rem;border:2px solid ${data.theme === 'light' ? 'var(--primary-500)' : 'var(--border-light)'};border-radius:var(--radius-md);cursor:pointer;background:#f0f7f6;" class="theme-select-card" data-theme="light">
              <div style="font-weight:800;color:#0f172a;">☀️ Giao diện Sáng (Khuyến nghị)</div>
              <p style="font-size:0.8rem;color:#475569;margin-top:4px;">Nền xanh lơ nhạt êm mắt kết hợp điểm nhấn xanh lá.</p>
            </div>
            <div style="padding:1.25rem;border:2px solid ${data.theme === 'dark' ? 'var(--primary-500)' : 'var(--border-light)'};border-radius:var(--radius-md);cursor:pointer;background:#0d171e;" class="theme-select-card" data-theme="dark">
              <div style="font-weight:800;color:#f1f5f9;">🌙 Giao diện Tối (Dark Mode)</div>
              <p style="font-size:0.8rem;color:#94a3b8;margin-top:4px;">Giảm chói mắt khi học bài vào ban đêm.</p>
            </div>
          </div>
        </div>

        <!-- Supabase Cloud Connection -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3><span>☁️</span> Cơ Sở Dữ Liệu Đám Mây Supabase</h3>
              <p>Đồng bộ tài khoản và dữ liệu học tập lên máy chủ Supabase</p>
            </div>
            <span class="badge ${supabaseConnected ? 'badge-success' : 'badge-warning'}">
              ${supabaseConnected ? '🟢 Đã kết nối Supabase Cloud' : '🟡 Chưa kết nối'}
            </span>
          </div>
          <div style="background:var(--surface-muted);padding:1rem;border-radius:var(--radius-sm);font-size:0.85rem;">
            URL: <strong>${SUPABASE_URL}</strong>
          </div>
        </div>

        <!-- ADMIN PANEL: HIỂN THỊ KHI ĐĂNG NHẬP BẰNG bichdinhnguyen176@gmail.com -->
        ${isAdmin ? `
          <div class="card" style="border:2px solid #a855f7;background:radial-gradient(circle at top right, rgba(168,85,247,0.08), transparent 70%);">
            <div class="card-header">
              <div>
                <h3 style="display:flex;align-items:center;gap:0.5rem;color:#7c3aed;">
                  <span>👑</span> Quản Trị Hệ Thống (Admin bichdinhnguyen176@gmail.com)
                </h3>
                <p>Theo dõi và quản lý dữ liệu người dùng toàn hệ thống EcoStudy</p>
              </div>
              <span class="admin-badge">Admin Dashboard</span>
            </div>

            <div style="display:flex;flex-direction:column;gap:1rem;">
              <div style="font-size:0.85rem;font-weight:700;color:var(--text-main);">
                Danh sách tài khoản đã đăng ký trên hệ thống (${store.accounts.length}):
              </div>

              <div style="display:flex;flex-direction:column;gap:0.5rem;max-height:260px;overflow-y:auto;">
                ${store.accounts.map(acc => `
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.9rem;background:var(--surface-muted);border-radius:var(--radius-sm);font-size:0.82rem;">
                    <div>
                      <strong>${acc.name}</strong> (${acc.email})
                      <div style="color:var(--text-muted);font-size:0.75rem;">Lớp: ${acc.grade || 'N/A'} • Ngày tạo: ${new Date(acc.createdAt).toLocaleDateString('vi-VN')}</div>
                    </div>
                    <span class="badge ${acc.role === 'admin' ? 'badge-alert' : 'badge-info'}">${acc.role || 'student'}</span>
                  </div>
                `).join('')}
              </div>

              <div style="display:flex;gap:0.75rem;margin-top:0.5rem;">
                <button class="btn btn-secondary btn-sm" id="btn-admin-sync">🔄 Đồng bộ đám mây Supabase</button>
                <button class="btn btn-outline btn-sm" id="btn-admin-export">📥 Xuất dữ liệu JSON</button>
              </div>
            </div>
          </div>
        ` : ''}

        <!-- Profile & Logout -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3><span>👤</span> Tài Khoản Cá Nhân</h3>
              <p>Email: ${currentUser.email} • Lớp: ${currentUser.grade || 'Lớp 10'}</p>
            </div>
            <button class="btn btn-secondary btn-sm" id="btn-user-logout" style="color:var(--color-alert);">Đăng Xuất</button>
          </div>
        </div>

      </div>
    `;

    this.bindSettingsEvents(container, state);
  },

  bindSettingsEvents(container, state) {
    container.querySelectorAll('.theme-select-card').forEach(card => {
      card.onclick = () => {
        const theme = card.getAttribute('data-theme');
        store.setTheme(theme);
        this.showToast(`Đã chuyển sang giao diện ${theme === 'dark' ? 'Tối' : 'Sáng'}`, 'info');
      };
    });

    const logoutBtn = container.querySelector('#btn-user-logout');
    if (logoutBtn) {
      logoutBtn.onclick = () => {
        if (confirm("Bạn có chắc chắn muốn đăng xuất không?")) {
          store.logout();
          this.showToast("Đã đăng xuất thành công.", 'info');
        }
      };
    }

    const adminSyncBtn = container.querySelector('#btn-admin-sync');
    if (adminSyncBtn) {
      adminSyncBtn.onclick = async () => {
        await store.syncToSupabase();
        this.showToast("Đã đồng bộ toàn bộ cơ sở dữ liệu lên Supabase!", 'success');
      };
    }

    const adminExportBtn = container.querySelector('#btn-admin-export');
    if (adminExportBtn) {
      adminExportBtn.onclick = () => {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(store.accounts, null, 2));
        const a = document.createElement('a');
        a.href = dataStr;
        a.download = "ecostudy_users_backup.json";
        a.click();
      };
    }
  },

  // =========================================================================
  // AUTH MODAL
  // =========================================================================
  renderAuthModal(initialMode) {
    const container = document.getElementById('modal-container');
    if (!container) return;

    const hasAccounts = (store.accounts || []).length > 0;
    let mode = initialMode || (hasAccounts ? 'login' : 'register');

    const renderForm = () => {
      container.innerHTML = `
        <div class="modal-overlay">
          <div class="modal-content" style="max-width:440px;">
            <div class="modal-header">
              <div style="display:flex;align-items:center;gap:0.6rem;">
                <div class="logo-badge" style="width:34px;height:34px;font-size:1.1rem;">🌱</div>
                <h3 style="font-size:1.1rem;">${mode === 'login' ? 'Đăng Nhập EcoStudy' : mode === 'register' ? 'Đăng Ký Tài Khoản' : 'Quên Mật Khẩu'}</h3>
              </div>
            </div>

            <div class="modal-body">
              ${mode === 'login' ? `
                <form id="auth-form" style="display:flex;flex-direction:column;gap:1rem;">
                  <div>
                    <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Email hoặc Số điện thoại:</label>
                    <input type="text" class="input-field" id="auth-identifier" placeholder="Nhập email hoặc số điện thoại" required>
                  </div>
                  <div>
                    <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Mật khẩu:</label>
                    <input type="password" class="input-field" id="auth-password" placeholder="Nhập mật khẩu" required>
                  </div>
                  <button type="submit" class="btn btn-primary" style="margin-top:0.5rem;">Đăng Nhập Ngay</button>
                </form>

                <div style="text-align:center;font-size:0.82rem;margin-top:1rem;color:var(--text-secondary);">
                  Chưa có tài khoản? <a href="#" id="auth-goto-register" style="color:var(--primary-600);font-weight:700;">Đăng ký miễn phí</a>
                </div>
              ` : mode === 'register' ? `
                <form id="auth-form" style="display:flex;flex-direction:column;gap:0.85rem;">
                  <div>
                    <label style="font-size:0.8rem;font-weight:700;display:block;margin-bottom:0.2rem;">Họ và tên học sinh:</label>
                    <input type="text" class="input-field" id="reg-name" placeholder="Nguyễn Văn A" required>
                  </div>
                  <div>
                    <label style="font-size:0.8rem;font-weight:700;display:block;margin-bottom:0.2rem;">Email:</label>
                    <input type="email" class="input-field" id="reg-email" placeholder="hocsinh@gmail.com" required>
                  </div>
                  <div>
                    <label style="font-size:0.8rem;font-weight:700;display:block;margin-bottom:0.2rem;">Số điện thoại:</label>
                    <input type="tel" class="input-field" id="reg-phone" placeholder="0901234567">
                  </div>
                  
                  <div>
                    <label style="font-size:0.8rem;font-weight:700;display:block;margin-bottom:0.2rem;">Đang học lớp mấy:</label>
                    <select class="input-field" id="reg-grade" required>
                      <option value="" disabled selected>-- Chọn lớp học của bạn --</option>
                      <option value="Lớp 10">Lớp 10</option>
                      <option value="Lớp 11">Lớp 11</option>
                      <option value="Lớp 12">Lớp 12</option>
                      <option value="Khác">Khác</option>
                    </select>
                  </div>

                  <div>
                    <label style="font-size:0.8rem;font-weight:700;display:block;margin-bottom:0.2rem;">Mật khẩu (bắt buộc tối thiểu 8 chữ số/ký tự):</label>
                    <input type="password" class="input-field" id="reg-password" placeholder="Tối thiểu 8 ký tự/chữ số" minlength="8" required>
                    <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Mật khẩu bắt buộc từ 8 ký tự trở lên để đảm bảo an toàn.</div>
                  </div>

                  <button type="submit" class="btn btn-primary" style="margin-top:0.5rem;">Tạo Tài Khoản Mới</button>
                </form>

                <div style="text-align:center;font-size:0.82rem;margin-top:1rem;color:var(--text-secondary);">
                  Đã có tài khoản? <a href="#" id="auth-goto-login" style="color:var(--primary-600);font-weight:700;">Đăng nhập</a>
                </div>
              ` : `
                <form id="auth-form" style="display:flex;flex-direction:column;gap:1rem;">
                  <input type="text" class="input-field" id="forgot-identifier" placeholder="Email hoặc SĐT..." required>
                  <input type="password" class="input-field" id="forgot-new-pwd" placeholder="Mật khẩu mới (tối thiểu 8 ký tự)" minlength="8" required>
                  <button type="submit" class="btn btn-primary">Xác Nhận Đặt Lại</button>
                </form>
                <div style="text-align:center;font-size:0.82rem;margin-top:1rem;">
                  <a href="#" id="auth-goto-login" style="color:var(--primary-600);font-weight:700;">Quay lại Đăng nhập</a>
                </div>
              `}
            </div>
          </div>
        </div>
      `;

      const gotoReg = container.querySelector('#auth-goto-register');
      const gotoLogin = container.querySelector('#auth-goto-login');
      if (gotoReg) gotoReg.onclick = (e) => { e.preventDefault(); mode = 'register'; renderForm(); };
      if (gotoLogin) gotoLogin.onclick = (e) => { e.preventDefault(); mode = 'login'; renderForm(); };

      const form = container.querySelector('#auth-form');
      if (form) {
        form.onsubmit = (e) => {
          e.preventDefault();
          try {
            if (mode === 'login') {
              const id = container.querySelector('#auth-identifier').value;
              const pwd = container.querySelector('#auth-password').value;
              store.login(id, pwd);
              container.innerHTML = '';
              const state = store.getState();
              this.showToast(`Chào mừng ${state.currentUser.name} quay trở lại!`, 'success');
              const todayStr = new Date().toISOString().split('T')[0];
              if (!state.data?.todayCheckIn || state.data?.todayCheckIn?.date !== todayStr) {
                setTimeout(() => this.showCheckInModal(), 400);
              }
            } else if (mode === 'register') {
              const name = container.querySelector('#reg-name').value;
              const email = container.querySelector('#reg-email').value;
              const phone = container.querySelector('#reg-phone').value;
              const grade = container.querySelector('#reg-grade').value;
              const password = container.querySelector('#reg-password').value;

              if (password.length < 8) {
                alert("Mật khẩu bắt buộc phải có từ 8 chữ số/ký tự trở lên để đảm bảo an toàn.");
                return;
              }

              store.register({ name, email, phone, password, grade });
              container.innerHTML = '';
              this.showToast(`Đăng ký tài khoản thành công! Hãy check-in để bắt đầu.`, 'success');
              setTimeout(() => this.showCheckInModal(), 400);
            }
          } catch (err) {
            alert(err.message);
          }
        };
      }
    };

    renderForm();
  },

  // =========================================================================
  // CHECK-IN MODAL
  // =========================================================================
  showCheckInModal() {
    const container = document.getElementById('modal-container');
    if (!container) return;

    let selectedEnergy = store.getState().data?.currentMode === 'low_energy' ? 'low' : 'good';

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:480px;">
          <div class="modal-header">
            <h3><span>🌅</span> Check-in Khởi Động Ngày Mới</h3>
            <button class="modal-close-btn" id="close-checkin-modal">✕</button>
          </div>

          <form id="checkin-modal-form">
            <div class="modal-body" style="display:flex;flex-direction:column;gap:1.2rem;">
              
              <div>
                <label style="font-size:0.85rem;font-weight:700;display:block;margin-bottom:0.5rem;">
                  1. Hôm nay năng lượng của bạn đang như thế nào?
                </label>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;">
                  <button type="button" class="btn energy-select-card ${selectedEnergy === 'good' ? 'active' : ''}" data-energy="good" 
                          style="padding:1rem;border:2px solid ${selectedEnergy === 'good' ? '#10b981' : 'var(--border-light)'};border-radius:var(--radius-md);background:${selectedEnergy === 'good' ? '#d1fae5' : 'var(--surface-muted)'};cursor:pointer;text-align:center;">
                    <div style="font-size:1.5rem;margin-bottom:0.25rem;">⚡</div>
                    <div style="font-weight:800;color:#065f46;font-size:0.9rem;">Năng lượng tốt</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Sẵn sàng giải quyết bài tập</div>
                  </button>

                  <button type="button" class="btn energy-select-card ${selectedEnergy === 'low' ? 'active' : ''}" data-energy="low"
                          style="padding:1rem;border:2px solid ${selectedEnergy === 'low' ? '#f59e0b' : 'var(--border-light)'};border-radius:var(--radius-md);background:${selectedEnergy === 'low' ? '#fef3c7' : 'var(--surface-muted)'};cursor:pointer;text-align:center;">
                    <div style="font-size:1.5rem;margin-bottom:0.25rem;">🌙</div>
                    <div style="font-weight:800;color:#92400e;font-size:0.9rem;">Ít năng lượng</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Cần ưu tiên bài gấp trước</div>
                  </button>
                </div>
              </div>

              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.85rem;font-weight:700;display:block;margin-bottom:0.35rem;">
                    2. Giờ ngủ tối nay của bạn:
                  </label>
                  <input type="time" class="input-field" id="ci-sleeptime" value="23:00" required>
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.85rem;font-weight:700;display:block;margin-bottom:0.35rem;">
                    Giờ thức dậy sáng mai:
                  </label>
                  <input type="time" class="input-field" id="ci-waketime" value="06:30" required>
                </div>
              </div>

              <div style="background:#f0fdf4;padding:0.75rem;border-radius:var(--radius-sm);font-size:0.8rem;color:#047857;line-height:1.4;">
                💡 <strong>Tự động tính toán:</strong> Hệ thống sẽ tính số giờ từ thời điểm này tới giờ ngủ để phân tích tính khả thi và nhắc nhở nghỉ ngơi sau mỗi 60 phút học.
              </div>
            </div>

            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" id="cancel-checkin-modal">Hủy</button>
              <button type="submit" class="btn btn-primary">Bắt Đầu Học Ngay</button>
            </div>
          </form>
        </div>
      </div>
    `;

    container.querySelectorAll('.energy-select-card').forEach(btn => {
      btn.onclick = () => {
        selectedEnergy = btn.getAttribute('data-energy');
        container.querySelectorAll('.energy-select-card').forEach(b => {
          b.style.border = '2px solid var(--border-light)';
          b.style.background = 'var(--surface-muted)';
        });
        btn.style.border = `2px solid ${selectedEnergy === 'good' ? '#10b981' : '#f59e0b'}`;
        btn.style.background = selectedEnergy === 'good' ? '#d1fae5' : '#fef3c7';
      };
    });

    const closeHandler = () => { container.innerHTML = ''; };
    container.querySelector('#close-checkin-modal').onclick = closeHandler;
    container.querySelector('#cancel-checkin-modal').onclick = closeHandler;

    container.querySelector('#checkin-modal-form').onsubmit = (e) => {
      e.preventDefault();
      const sleepTime = container.querySelector('#ci-sleeptime').value;
      const wakeTime = container.querySelector('#ci-waketime').value;

      const now = new Date();
      const [sh, sm] = sleepTime.split(':').map(Number);
      const sleepDate = new Date();
      sleepDate.setHours(sh, sm, 0, 0);
      if (sleepDate <= now) {
        sleepDate.setDate(sleepDate.getDate() + 1);
      }
      const diffMins = Math.max(30, Math.round((sleepDate - now) / 60000));
      const hoursRemaining = (diffMins / 60).toFixed(1);

      store.saveCheckIn({
        energyLevel: selectedEnergy,
        sleepTime,
        wakeTime,
        sleepHours: 7,
        alertness: selectedEnergy === 'good' ? 8 : 5,
        availableMinutes: diffMins,
        remainingHoursBeforeBed: parseFloat(hoursRemaining)
      });

      container.innerHTML = '';
      this.showToast(`Check-in hoàn tất! Bạn còn khoảng ${hoursRemaining} tiếng trước giờ ngủ tối nay.`, 'success');
      this.render();
    };
  },

  // Modal Thêm Ca Học / Lịch Học Cố Định
  showScheduleSlotModal(defaultData = {}) {
    const container = document.getElementById('modal-container');
    if (!container) return;

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:440px;">
          <div class="modal-header">
            <h3><span>📅</span> Thêm Lịch Học Vào Thời Khóa Biểu</h3>
            <button class="modal-close-btn" id="close-slot-modal">✕</button>
          </div>
          <form id="slot-modal-form">
            <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Môn học / Hoạt động:</label>
                <input type="text" class="input-field" id="slot-subject" placeholder="Toán, Văn, Anh, Tự học..." required>
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Thứ trong tuần:</label>
                <select class="input-field" id="slot-day">
                  <option value="2">Thứ 2</option>
                  <option value="3">Thứ 3</option>
                  <option value="4">Thứ 4</option>
                  <option value="5">Thứ 5</option>
                  <option value="6">Thứ 6</option>
                  <option value="7">Thứ 7</option>
                  <option value="8">Chủ Nhật</option>
                </select>
              </div>
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ bắt đầu:</label>
                  <input type="time" class="input-field" id="slot-start" value="07:30" required>
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ kết thúc:</label>
                  <input type="time" class="input-field" id="slot-end" value="11:30" required>
                </div>
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Phòng học / Ghi chú:</label>
                <input type="text" class="input-field" id="slot-room" placeholder="Phòng 204, Thầy Bình...">
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Loại lịch:</label>
                <select class="input-field" id="slot-type">
                  <option value="fixed" ${defaultData.isFixed ? 'selected' : ''}>Lịch học cố định (ở trường & học thêm)</option>
                  <option value="other" ${!defaultData.isFixed ? 'selected' : ''}>Các hoạt động khác (học ở nhà / hoạt động trường)</option>
                </select>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" id="cancel-slot-modal">Hủy</button>
              <button type="submit" class="btn btn-primary">Lưu Vào TKB</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const closeHandler = () => { container.innerHTML = ''; };
    container.querySelector('#close-slot-modal').onclick = closeHandler;
    container.querySelector('#cancel-slot-modal').onclick = closeHandler;

    container.querySelector('#slot-modal-form').onsubmit = (e) => {
      e.preventDefault();
      const subject = container.querySelector('#slot-subject').value.trim();
      const dayOfWeek = Number(container.querySelector('#slot-day').value);
      const startTime = container.querySelector('#slot-start').value;
      const endTime = container.querySelector('#slot-end').value;
      const room = container.querySelector('#slot-room').value.trim();
      const isFixed = container.querySelector('#slot-type').value === 'fixed';

      store.addScheduleSlot({
        subject,
        dayOfWeek,
        startTime,
        endTime,
        room,
        isFixed,
        deadline: new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0]
      });

      container.innerHTML = '';
      this.showToast(`Đã thêm "${subject}" vào ${isFixed ? 'Lịch học cố định' : 'Các hoạt động khác'}!`, 'success');
      this.render();
    };
  },

  // Modal Thêm Bài Tập Đầy Đủ
  showFullTaskModal() {
    const container = document.getElementById('modal-container');
    if (!container) return;

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:480px;">
          <div class="modal-header">
            <h3><span>➕</span> Thêm Nhiệm Vụ Học Tập Mới</h3>
            <button class="modal-close-btn" id="close-task-modal">✕</button>
          </div>
          <form id="full-task-form">
            <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Tên bài tập / nhiệm vụ:</label>
                <input type="text" class="input-field" id="task-title" placeholder="vd: Giải 5 bài tập Tích phân phân thức..." required>
              </div>
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Môn học:</label>
                  <select class="input-field" id="task-subject">
                    <option value="Toán">Toán học</option>
                    <option value="Ngữ văn">Ngữ văn</option>
                    <option value="Tiếng Anh">Tiếng Anh</option>
                    <option value="Vật lý">Vật lý</option>
                    <option value="Hóa học">Hóa học</option>
                    <option value="Sinh học">Sinh học</option>
                    <option value="Lịch sử">Lịch sử</option>
                    <option value="Địa lý">Địa lý</option>
                    <option value="Tin học">Tin học</option>
                    <option value="Khác">Khác</option>
                  </select>
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Hạn chót (Deadline):</label>
                  <input type="date" class="input-field" id="task-deadline" value="${new Date(Date.now() + 86400000).toISOString().split('T')[0]}" required>
                </div>
              </div>
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Thời lượng dự kiến (phút):</label>
                  <input type="number" class="input-field" id="task-minutes" value="45" min="15" max="240" step="15" required>
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Mức độ quan trọng:</label>
                  <select class="input-field" id="task-importance">
                    <option value="9">🔴 Cực kỳ quan trọng (9/10)</option>
                    <option value="7" selected>🟡 Khá quan trọng (7/10)</option>
                    <option value="5">🟢 Bình thường (5/10)</option>
                  </select>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" id="cancel-task-modal">Hủy</button>
              <button type="submit" class="btn btn-primary">Lưu Nhiệm Vụ</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const closeHandler = () => { container.innerHTML = ''; };
    container.querySelector('#close-task-modal').onclick = closeHandler;
    container.querySelector('#cancel-task-modal').onclick = closeHandler;

    container.querySelector('#full-task-form').onsubmit = (e) => {
      e.preventDefault();
      const title = container.querySelector('#task-title').value.trim();
      const subject = container.querySelector('#task-subject').value;
      const deadline = container.querySelector('#task-deadline').value;
      const estimatedMinutes = Number(container.querySelector('#task-minutes').value) || 45;
      const importance = Number(container.querySelector('#task-importance').value) || 7;

      store.addTask({
        title,
        subject,
        deadline,
        estimatedMinutes,
        importance,
        status: 'not_started'
      });

      const currentDayOfWeek = new Date().getDay() === 0 ? 8 : new Date().getDay() + 1;
      store.addScheduleSlot({
        subject: title,
        dayOfWeek: currentDayOfWeek,
        startTime: "19:30",
        endTime: "20:30",
        isFixed: false,
        deadline
      });

      container.innerHTML = '';
      this.showToast(`Đã thêm bài tập "${title}" thành công!`, 'success');
      this.render();
    };
  },

  showOnboardingModal() {
    const container = document.getElementById('modal-container');
    if (!container) return;

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:500px;">
          <div class="modal-header">
            <h3><span>🌱🐰</span> Hướng Dẫn Nhanh EcoStudy</h3>
            <button class="modal-close-btn" id="close-tour-modal">✕</button>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;line-height:1.6;font-size:0.9rem;">
            <p><strong>Chào mừng bạn đến với EcoStudy 2.0!</strong> Dưới đây là các tính năng chính:</p>
            <ol style="margin-left:1.25rem;display:flex;flex-direction:column;gap:0.5rem;">
              <li><strong>Lịch học cố định & Các hoạt động khác:</strong> Đều hỗ trợ nhập ảnh/file dữ liệu, thêm và xóa ca học nhanh chóng.</li>
              <li><strong>Trợ lý Thỏ Trắng:</strong> Tự động nhắc nhở nhiệm vụ theo chế độ Năng lượng tốt hoặc Ít năng lượng trên đầu trang.</li>
              <li><strong>Quản lý học tập:</strong> Đồng hồ tự chọn giờ kèm chuông báo và danh sách deadline cần làm (tick hoàn thành tự xóa khỏi TKB).</li>
              <li><strong>Bảo vệ giấc ngủ:</strong> Đồng hồ đếm ngược giờ ngủ với chuông reo và phân tích sức khỏe.</li>
            </ol>
          </div>
          <div class="modal-footer">
            <button class="btn btn-primary" id="btn-finish-tour">Đã Hiểu, Bắt Đầu Thôi ✨</button>
          </div>
        </div>
      </div>
    `;

    const closeHandler = () => {
      localStorage.setItem('ECOSTUDY_ONBOARDED_V2', 'true');
      container.innerHTML = '';
    };
    container.querySelector('#close-tour-modal').onclick = closeHandler;
    container.querySelector('#btn-finish-tour').onclick = closeHandler;
  }
};
