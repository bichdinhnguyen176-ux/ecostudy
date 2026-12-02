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
import { sendEmailReminder, EMAIL_CONFIG } from './emailConfig.js';

// Web Audio Looping Chime Alarm
let timerAudioCtx = null;
let timerAlarmInterval = null;

export function playTimerAlarmChime() {
  if (timerAlarmInterval) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    timerAudioCtx = new AudioContext();

    const chimeCycle = () => {
      if (!timerAudioCtx || timerAudioCtx.state === 'closed') return;
      const now = timerAudioCtx.currentTime;
      // High pleasant bells: E5, G#5, B5, E6
      const notes = [659.25, 830.61, 987.77, 1318.51];
      notes.forEach((freq, idx) => {
        const osc = timerAudioCtx.createOscillator();
        const gain = timerAudioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.28, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.7);
        osc.connect(gain);
        gain.connect(timerAudioCtx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.75);
      });
    };

    chimeCycle();
    timerAlarmInterval = setInterval(chimeCycle, 1600);
  } catch (e) {
    console.warn("Timer alarm chime error:", e);
  }
}

export function stopTimerAlarmChime() {
  if (timerAlarmInterval) {
    clearInterval(timerAlarmInterval);
    timerAlarmInterval = null;
  }
  if (timerAudioCtx) {
    try { timerAudioCtx.close(); } catch (e) { }
    timerAudioCtx = null;
  }
}

// Gentle Web Audio Looping Bedtime Alarm Chime (Nhạc chuông nhắc ngủ nhẹ nhàng)
let bedtimeAudioCtx = null;
let bedtimeAlarmInterval = null;

export function playBedtimeAlarmChime() {
  if (bedtimeAlarmInterval) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    bedtimeAudioCtx = new AudioContext();

    const playLullabyTones = () => {
      if (!bedtimeAudioCtx || bedtimeAudioCtx.state === 'closed') return;
      const now = bedtimeAudioCtx.currentTime;
      // Gentle music box tones: C5, E5, G5, C6, G5
      const notes = [523.25, 659.25, 783.99, 1046.50, 783.99];
      notes.forEach((freq, idx) => {
        const osc = bedtimeAudioCtx.createOscillator();
        const gain = bedtimeAudioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.28);
        gain.gain.setValueAtTime(0.22, now + idx * 0.28);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.28 + 1.2);
        osc.connect(gain);
        gain.connect(bedtimeAudioCtx.destination);
        osc.start(now + idx * 0.28);
        osc.stop(now + idx * 0.28 + 1.25);
      });
    };

    playLullabyTones();
    bedtimeAlarmInterval = setInterval(playLullabyTones, 2200);
  } catch (e) {
    console.warn("Bedtime alarm chime error:", e);
  }
}

export function stopBedtimeAlarmChime() {
  if (bedtimeAlarmInterval) {
    clearInterval(bedtimeAlarmInterval);
    bedtimeAlarmInterval = null;
  }
  if (bedtimeAudioCtx) {
    try { bedtimeAudioCtx.close(); } catch (e) { }
    bedtimeAudioCtx = null;
  }
}

// Task Domain Advice Engine (Gợi ý khắc phục gắn chặt với từng môn học / nhiệm vụ)
export function getTaskSpecificAdvice(title) {
  const t = (title || '').toLowerCase();

  if (t.includes('văn') || t.includes('soạn') || t.includes('thơ') || t.includes('truyện') || t.includes('thuyền') || t.includes('tác phẩm') || t.includes('nghị luận') || t.includes('đọc hiểu') || t.includes('tiếng việt')) {
    return {
      domain: "Ngữ Văn",
      icon: "",
      solution: "Hãy bắt đầu bằng việc lập sơ đồ dàn ý phân tách luận điểm rõ ràng (Mở bài - Luận điểm 1 - Luận điểm 2 - Đánh giá nghệ thuật), chuẩn bị trước 2 - 3 dẫn chứng tiêu biểu thay vì vừa nghĩ vừa viết. Phân bổ thời gian: 5 phút đọc hiểu & lập dàn ý, 20 phút viết thân đoạn và 5 phút soát lỗi diễn đạt/chính tả để bài viết sâu sắc và mạch lạc hơn."
    };
  }

  if (t.includes('toán') || t.includes('đại số') || t.includes('hình học') || t.includes('giải tích') || t.includes('tích phân') || t.includes('hàm số') || t.includes('lượng giác') || t.includes('vecto')) {
    return {
      domain: "Toán Học",
      icon: "",
      solution: "Tóm tắt các định lý và công thức cốt lõi ra giấy nháp trước khi giải bài. Phân loại câu hỏi từ nhận biết, thông hiểu đến vận dụng. Nếu gặp bài toán khó quá 10 phút chưa tìm ra hướng giải, hãy đánh dấu lại để hỏi thầy cô hoặc bạn bè thay vì bế tắc kéo dài."
    };
  }

  if (t.includes('anh') || t.includes('english') || t.includes('từ vựng') || t.includes('ngữ pháp') || t.includes('reading') || t.includes('listening') || t.includes('ielts') || t.includes('toeic')) {
    return {
      domain: "Tiếng Anh",
      icon: "",
      solution: "Học từ vựng theo cụm từ (collocations) và đặt câu trong ngữ cảnh thay vì học từ đơn lẻ. Khi làm bài đọc hiểu, gạch chân các từ khóa (keywords) trong câu hỏi trước khi rà soát đoạn văn để tránh bị bẫy từ đồng nghĩa."
    };
  }

  if (t.includes('lý') || t.includes('vật lý') || t.includes('quang học') || t.includes('dao động') || t.includes('sóng') || t.includes('điện')) {
    return {
      domain: "Vật Lý",
      icon: "",
      solution: "Vẽ hình mô phỏng hiện tượng và các vectơ lực/đại lượng trước khi lập công thức. Chú ý bước đổi đơn vị chuẩn SI (m, s, kg, Hz) trước khi bấm máy tính để không bị mất điểm oan."
    };
  }

  if (t.includes('hóa') || t.includes('este') || t.includes('peptit') || t.includes('axit') || t.includes('phản ứng') || t.includes('vô cơ') || t.includes('hữu cơ')) {
    return {
      domain: "Hóa Học",
      icon: "",
      solution: "Viết và cân bằng chính xác phương trình hóa học, xác định rõ chất phản ứng hết hay dư. Áp dụng linh hoạt các phương pháp giải nhanh như bảo toàn khối lượng, bảo toàn electron, bảo toàn nguyên tố thay vì giải theo cách đại số truyền thống."
    };
  }

  if (t.includes('sinh') || t.includes('di truyền') || t.includes('adn') || t.includes('nhiễm sắc thể') || t.includes('tiến hóa') || t.includes('sinh thái')) {
    return {
      domain: "Sinh Học",
      icon: "",
      solution: "Vẽ sơ đồ tư duy (mindmap) liên kết giữa cấu trúc tế bào và chức năng sinh học. Phân biệt rõ các quy luật di truyền Men-đen, tương tác gen và lập bảng so sánh các quá trình nguyên phân/giảm phân để tránh nhầm lẫn."
    };
  }

  if (t.includes('sử') || t.includes('lịch sử') || t.includes('chiến dịch') || t.includes('kháng chiến') || t.includes('hiệp định')) {
    return {
      domain: "Lịch Sử",
      icon: "",
      solution: "Lập trục thời gian (timeline) nối liền các mốc sự kiện quan trọng. Nhớ bài theo cấu trúc: Bối cảnh lịch sử ->Diễn biến chính ->Kết quả & Ý nghĩa lịch sử, tránh học thuộc lòng từng câu từng chữ rời rạc."
    };
  }

  if (t.includes('địa') || t.includes('địa lý') || t.includes('biểu đồ') || t.includes('khí hậu') || t.includes('kinh tế')) {
    return {
      domain: "Địa Lý",
      icon: "",
      solution: "Rèn luyện kỹ năng đọc Atlat Địa lý Việt Nam và nhận dạng nhanh các dạng biểu đồ (tròn, cột, đường, miền). Nắm vững nguyên lý địa lý tự nhiên để giải thích các hiện tượng khí hậu, địa hình một cách logic."
    };
  }

  if (t.includes('tin') || t.includes('code') || t.includes('lập trình') || t.includes('python') || t.includes('c++') || t.includes('pascal')) {
    return {
      domain: "Tin Học",
      icon: "",
      solution: "Viết thuật toán ra giấy nháp bằng mã giả (pseudocode) trước khi gõ code. Chia nhỏ bài toán thành các hàm con (functions) độc lập và in giá trị biến trung gian để debug từng bước."
    };
  }

  return {
    domain: "Kỹ Năng Tự Học",
    icon: "",
    solution: "Áp dụng kỹ thuật Pomodoro 25 phút tập trung sâu, tắt toàn bộ thông báo điện thoại và đặt ra mục tiêu cụ thể cần đạt được (ví dụ: hoàn thành trọn vẹn 3 câu hỏi hoặc tóm tắt 1 trang kiến thức) trước khi bắt đầu phiên học tiếp theo."
  };
}

export function sendBrowserPushNotification(title, body) {
  if (!("Notification" in window)) return;
  if (Notification.permission === "granted") {
    new Notification(title, { body, icon: "favicon.ico" });
  } else if (Notification.permission !== "denied") {
    Notification.requestPermission().then(perm => {
      if (perm === "granted") {
        new Notification(title, { body, icon: "favicon.ico" });
      }
    });
  }
}

export const UI = {
  activeTab: 'dashboard',
  activePlannerSubTab: 'overview', // 'overview' | 'deadlines' | 'completed'
  activeSettingsTab: 'profile', // 'profile' | 'ui' | 'notifications' | 'privacy' | 'admin'

  // Timer state ticker
  globalTimerTickerInterval: null,

  // Sleep reminder interval
  sleepCountdownInterval: null,
  bedtimeAlertPlayed: false,
  bedtimeAlarmRinging: false,
  bedtimeSnoozed: false,

  init() {
    this.initSplashScreen();
    this.initFloatingMiniTimer();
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

    // Start background sleep reminder ticker & global timer ticker
    this.startSleepReminderTicker();
    this.startGlobalTimerTicker();

    // Check and send Gmail deadline reminders (in 24h)
    setTimeout(() => this.checkAndSendDeadlineReminders(), 3000);
    setInterval(() => this.checkAndSendDeadlineReminders(), 5 * 60 * 1000);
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
    } catch (e) { }
  },

  // ---------------- TOAST NOTIFICATIONS ----------------
  showToast(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    const icon = type === 'alert' ? '' : type === 'warning' ? '' : type === 'success' ? '' : '';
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

  // ---------------- FLOATING MINI-TIMER & GLOBAL COUNTDOWN TICKER ----------------
  initFloatingMiniTimer() {
    if (document.getElementById('floating-mini-timer')) return;
    const miniEl = document.createElement('div');
    miniEl.id = 'floating-mini-timer';
    miniEl.className = 'floating-mini-timer';
    miniEl.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 99999;
      background: #ffffff;
      border: 2px solid var(--primary-500, #10b981);
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
      border-radius: 9999px;
      padding: 0.5rem 1.1rem;
      display: none;
      align-items: center;
      gap: 0.75rem;
      cursor: pointer;
      font-family: inherit;
    `;
    miniEl.innerHTML = `
      <div style="display: flex; flex-direction: column;">
        <span style="font-size: 0.65rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Đang học bài</span>
        <span id="floating-mini-timer-time" style="font-size: 1.15rem; font-weight: 800; color: var(--primary-600, #047857); line-height: 1;">25:00</span>
      </div>
      <button id="floating-mini-timer-toggle" style="background: var(--primary-500, #10b981); color: #fff; border: none; border-radius: 9999px; padding: 0.3rem 0.65rem; display: flex; align-items: center; justify-content: center; cursor: pointer; font-size: 0.75rem; font-weight: 700;">Tạm dừng</button>
    `;
    document.body.appendChild(miniEl);

    miniEl.onclick = (e) => {
      if (e.target.id === 'floating-mini-timer-toggle') return;
      this.switchTab('tasks');
    };

    const toggleBtn = miniEl.querySelector('#floating-mini-timer-toggle');
    if (toggleBtn) {
      toggleBtn.onclick = (e) => {
        e.stopPropagation();
        if (store.globalTimer.running) {
          store.pauseTimer();
        } else {
          store.resumeTimer();
        }
      };
    }
  },

  startGlobalTimerTicker() {
    if (this.globalTimerTickerInterval) clearInterval(this.globalTimerTickerInterval);

    this.globalTimerTickerInterval = setInterval(() => {
      const timer = store.globalTimer;
      const miniEl = document.getElementById('floating-mini-timer');
      const timeDisplayEl = document.getElementById('study-timer-display');
      const toggleStudyBtn = document.getElementById('btn-toggle-study-timer');

      if (timer.running) {
        const rem = store.getRemainingTimerSeconds();
        const mins = Math.floor(rem / 60);
        const secs = rem % 60;
        const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

        if (timeDisplayEl) timeDisplayEl.textContent = formatted;
        if (toggleStudyBtn) toggleStudyBtn.textContent = 'Tạm Dừng';

        const miniTimeEl = document.getElementById('floating-mini-timer-time');
        const miniToggleBtn = document.getElementById('floating-mini-timer-toggle');
        if (miniTimeEl) miniTimeEl.textContent = formatted;
        if (miniToggleBtn) miniToggleBtn.textContent = 'Tạm dừng';

        if (miniEl) {
          if (this.activeTab !== 'tasks') {
            miniEl.style.display = 'flex';
          } else {
            miniEl.style.display = 'none';
          }
        }

        if (rem <= 0) {
          if (miniEl) miniEl.style.display = 'none';
          if (toggleStudyBtn) toggleStudyBtn.textContent = 'Bắt Đầu Học';
          playTimerAlarmChime();
          this.showTimerAlarmModal();
          sendBrowserPushNotification("EcoStudy: Hết giờ học tập!", "Phiên học tập đã kết thúc. Hãy đứng dậy vươn vai và thư giãn nhé!");
        }
      } else {
        if (toggleStudyBtn) toggleStudyBtn.textContent = timer.remainingSeconds < timer.durationMinutes * 60 ? 'Tiếp Tục' : 'Bắt Đầu Học';
        const miniToggleBtn = document.getElementById('floating-mini-timer-toggle');
        if (miniToggleBtn) miniToggleBtn.textContent = 'Tiếp tục';

        if (miniEl) {
          if (timer.remainingSeconds > 0 && timer.remainingSeconds < timer.durationMinutes * 60 && this.activeTab !== 'tasks') {
            miniEl.style.display = 'flex';
            const mins = Math.floor(timer.remainingSeconds / 60);
            const secs = timer.remainingSeconds % 60;
            const miniTimeEl = document.getElementById('floating-mini-timer-time');
            if (miniTimeEl) miniTimeEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
          } else {
            miniEl.style.display = 'none';
          }
        }
      }
    }, 1000);
  },

  showTimerAlarmModal() {
    const container = document.getElementById('modal-container');
    if (!container) return;

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width: 480px; text-align: center; border: 2px solid #10b981;">
          <div style="font-size: 3.5rem; margin-bottom: 0.5rem; animation: bounce 1s infinite;"></div>
          <h2 style="color: #047857; margin-bottom: 0.5rem;">Hết Giờ Học Tập!</h2>
          <p style="color: var(--text-secondary); font-size: 0.95rem; line-height: 1.5; margin-bottom: 1.5rem;">
            Chúc mừng bạn đã hoàn thành phiên tập trung học tập xuất sắc! Hãy đứng dậy vận động nhẹ nhàng, uống một ngụm nước và thư giãn mắt trong 5 - 10 phút nhé.
          </p>
          <button id="btn-stop-alarm-sound" class="btn btn-primary btn-lg" style="width: 100%; font-size: 1.1rem; padding: 0.9rem;">
             Tắt Chuông & Nghỉ Ngơi
          </button>
        </div>
      </div>
    `;

    const stopBtn = container.querySelector('#btn-stop-alarm-sound');
    if (stopBtn) {
      stopBtn.onclick = () => {
        stopTimerAlarmChime();
        container.innerHTML = '';
        store.resetTimer();
        this.render();
      };
    }
  },

  // ---------------- GMAIL DEADLINE SCANNER (NHẮC TRƯỚC 24H) ----------------
  checkAndSendDeadlineReminders() {
    const state = store.getState();
    if (!state.isLoggedIn || !state.data) return;

    const emailSettings = state.data.settings;
    if (!emailSettings || emailSettings.notifyEmail === false) return;

    const targetEmail = emailSettings.targetEmail || state.currentUser?.email;
    if (!targetEmail) return;

    const tasks = state.data.tasks || [];
    const now = Date.now();
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;

    tasks.forEach(async (task) => {
      if (task.status === 'completed' || task.reminderSent24h) return;
      if (!task.deadline) return;

      const deadlineStr = `${task.deadline}T23:59:59`;
      const deadlineTime = new Date(deadlineStr).getTime();
      const diff = deadlineTime - now;

      if (diff > 0 && diff <= ONE_DAY_MS) {
        task.reminderSent24h = true;
        store.saveUserData();

        const timeFormatted = `${task.timeSlot ? `${task.timeSlot}, ` : ''}ngày ${new Date(task.deadline).toLocaleDateString('vi-VN')}`;
        try {
          await sendEmailReminder({
            to_email: targetEmail,
            task_name: task.title,
            deadline_time: timeFormatted,
            message: `Chào bạn, hôm nay/ngày mai bạn có nhiệm vụ "${task.title}" cần hoàn thành vào lúc ${timeFormatted}. Hãy truy cập web để kiểm tra và cập nhật tiến độ nhé!`
          });

          store.addNotification({
            type: "system",
            title: ` Đã gửi email nhắc deadline: ${task.title}`,
            message: `Đã tự động gửi thư nhắc nhở đến ${targetEmail} cho nhiệm vụ đến hạn trong 24h tới.`,
            priority: "medium"
          });
        } catch (err) {
          console.warn("Gửi Gmail nhắc deadline lỗi:", err);
        }
      }
    });
  },

  // ---------------- TIMETABLE FILE PARSER & REVIEW MODAL ----------------
  _parseDayValue(raw) {
    if (!raw) return null;
    const s = String(raw).toLowerCase().trim();
    if (/thứ\s*2|t2\b|\b2\b|hai|mon/i.test(s)) return 2;
    if (/thứ\s*3|t3\b|\b3\b|ba\b|tue/i.test(s)) return 3;
    if (/thứ\s*4|t4\b|\b4\b|tư|bốn|wed/i.test(s)) return 4;
    if (/thứ\s*5|t5\b|\b5\b|năm|thu/i.test(s)) return 5;
    if (/thứ\s*6|t6\b|\b6\b|sáu|fri/i.test(s)) return 6;
    if (/thứ\s*7|t7\b|\b7\b|bảy|sat/i.test(s)) return 7;
    if (/chủ\s*nhật|cn\b|\b8\b|nhật|sun/i.test(s)) return 8;
    return null;
  },

  _parseTimeRange(raw, isFixed) {
    if (!raw) return { start: '', end: '', matched: false };
    const str = String(raw).trim();
    const timeMatches = str.match(/\b([01]?\d|2[0-3])\s*[:hg]\s*([0-5]\d)?\b/gi);
    const parsedTimes = (timeMatches || []).filter(t => /[:hg]/i.test(t));
    const norm = t => {
      const [h, m] = t.toLowerCase().replace(/\s+/g, '').split(/[:hg]/);
      return `${h.padStart(2, '0')}:${(m || '00').padStart(2, '0')}`;
    };
    if (parsedTimes.length >= 2) {
      return { start: norm(parsedTimes[0]), end: norm(parsedTimes[1]), matched: true };
    }
    if (parsedTimes.length === 1) {
      return { start: norm(parsedTimes[0]), end: '', matched: true };
    }
    return { start: '', end: '', matched: false };
  },

  _extractSlotsFromRows(rows, isFixed) {
    const slots = [];
    if (!Array.isArray(rows) || rows.length === 0) return slots;

    // 1. Check if there is a matrix/grid header row (columns = Thứ 2..CN)
    let headerRowIdx = -1;
    let dayColMap = {};
    for (let r = 0; r < Math.min(rows.length, 10); r++) {
      const row = rows[r] || [];
      const map = {};
      let dayCols = 0;
      row.forEach((cell, c) => {
        const d = this._parseDayValue(cell);
        if (d !== null) {
          map[c] = d;
          dayCols++;
        }
      });
      if (dayCols >= 2) {
        headerRowIdx = r;
        dayColMap = map;
        break;
      }
    }

    if (headerRowIdx !== -1) {
      for (let r = headerRowIdx + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        let rowTime = null;
        for (let c = 0; c < row.length; c++) {
          if (dayColMap[c] !== undefined) continue;
          const t = this._parseTimeRange(row[c], isFixed);
          if (t.matched) {
            rowTime = t;
            break;
          }
        }
        Object.entries(dayColMap).forEach(([colIdxStr, dayOfWeek]) => {
          const c = Number(colIdxStr);
          const cellVal = String(row[c] ?? '').trim();
          if (!cellVal || /^[-–—]+$/.test(cellVal)) return;
          // Support multiple subjects/items in the same cell separated by newline or semicolon
          const parts = cellVal.split(/\r?\n|;/).map(s => s.trim()).filter(Boolean);
          parts.forEach(part => {
            const inlineTime = this._parseTimeRange(part, isFixed);
            const t = inlineTime.matched ? inlineTime : (rowTime || { start: isFixed ? "07:00" : "19:00", end: isFixed ? "07:45" : "20:00" });
            const cleanSubject = part.replace(/\b([01]?\d|2[0-3])[:h]([0-5]\d)\s*[-~–]\s*([01]?\d|2[0-3])[:h]([0-5]\d)\b/gi, '').trim();
            if (cleanSubject) {
              slots.push({
                dayOfWeek,
                startTime: t.start,
                endTime: t.end,
                subject: cleanSubject,
                room: "",
                isFixed: !!isFixed
              });
            }
          });
        });
      }
      if (slots.length > 0) return slots;
    }

    // 2. Row-based table parsing (e.g., Thứ | Giờ | Môn | Phòng)
    rows.forEach((row, idx) => {
      const cells = (row || []).map(c => String(c ?? '').trim()).filter(c => c !== '');
      if (cells.length === 0) return;
      const joinedLower = cells.join(' ').toLowerCase();
      if (idx === 0 && (joinedLower.includes('môn') || joinedLower.includes('subject') || joinedLower.includes('thứ'))) {
        if (!this._parseTimeRange(joinedLower, isFixed).matched && this._parseDayValue(cells[0]) === null) {
          return;
        }
      }

      let day = null;
      let time = { start: isFixed ? "07:30" : "19:30", end: isFixed ? "09:00" : "21:00", matched: false };
      const textCells = [];

      cells.forEach(cell => {
        if (day === null) {
          const d = this._parseDayValue(cell);
          if (d !== null && cell.length <= 15) {
            day = d;
            return;
          }
        }
        if (!time.matched) {
          const t = this._parseTimeRange(cell, isFixed);
          if (t.matched) {
            time = t;
            return;
          }
        }
        textCells.push(cell);
      });

      if (textCells.length > 0) {
        slots.push({
          dayOfWeek: day || 2,
          startTime: time.start,
          endTime: time.end,
          subject: textCells[0],
          room: textCells.slice(1).join(' - '),
          isFixed: !!isFixed
        });
      }
    });

    return slots;
  },

  _periodToTimeRange(session, p1, p2) {
    const pad = n => String(n).padStart(2, '0');
    const fmt = mins => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;
    if (session === 'Tối') {
      return { start: '18:30', end: '20:30' };
    }
    const base = session === 'Chiều' ? 13 * 60 : 7 * 60;
    const startMins = base + (Math.max(1, p1) - 1) * 50;
    const endMins = base + (Math.max(p1, p2) - 1) * 50 + 45;
    return { start: fmt(startMins), end: fmt(endMins) };
  },

  _normalizeFixedSlot(slot) {
    const s = { ...slot };
    const start = (s.startTime || '').trim();
    const end = (s.endTime || '').trim();

    if (start) {
      const [sh, sm] = start.split(':').map(Number);
      const [eh, em] = (end || start).split(':').map(Number);
      const sMins = (sh || 0) * 60 + (sm || 0);
      const eMins = (eh || 0) * 60 + (em || 0);
      if (sMins >= 17 * 60 || eMins > 17 * 60 + 15) {
        s.session = 'Tối';
      } else if (!s.session) {
        s.session = sMins >= 12 * 60 ? 'Chiều' : 'Sáng';
      }
    } else if (!s.session) {
      s.session = 'Sáng';
    }

    if (!s.scheduleType) {
      s.scheduleType = /học thêm|trung tâm|gia sư/i.test(`${s.room || ''} ${s.subject || ''}`)
        ? 'Học thêm'
        : 'Lịch trường';
    }

    if (s.session !== 'Tối' && (!s.periodStart || !s.periodEnd)) {
      const tietMatch = String(s.khungGio || '').match(/tiết\s*(\d+)(?:\s*[-~–]\s*(\d+))?/i);
      if (tietMatch) {
        s.periodStart = Math.min(5, Math.max(1, parseInt(tietMatch[1], 10)));
        s.periodEnd = Math.min(5, Math.max(s.periodStart, parseInt(tietMatch[2] || tietMatch[1], 10)));
      }
    }
    return s;
  },

  _findMatrixOverlaps(slots) {
    const overlapIndices = new Set();
    const norm = slots.map(s => this._normalizeFixedSlot(s));
    const toMins = t => {
      const [h, m] = String(t || '00:00').split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    for (let i = 0; i < norm.length; i++) {
      for (let j = i + 1; j < norm.length; j++) {
        const a = norm[i], b = norm[j];
        if (Number(a.dayOfWeek) !== Number(b.dayOfWeek)) continue;

        let isOverlap = false;
        if (a.startTime && a.endTime && b.startTime && b.endTime) {
          isOverlap = toMins(a.startTime) < toMins(b.endTime) && toMins(b.startTime) < toMins(a.endTime);
        } else if (!a.startTime && !b.startTime && a.session === b.session && a.periodStart && b.periodStart) {
          isOverlap = a.periodStart <= b.periodEnd && b.periodStart <= a.periodEnd;
        }

        if (isOverlap) {
          overlapIndices.add(i);
          overlapIndices.add(j);
          if (a.id) overlapIndices.add(a.id);
          if (b.id) overlapIndices.add(b.id);
        }
      }
    }
    return overlapIndices;
  },

  _renderFixedMatrixHTML(rawSlots, { isPreview = false } = {}) {
    const days = [
      { dayOfWeek: 2, label: 'Thứ 2' },
      { dayOfWeek: 3, label: 'Thứ 3' },
      { dayOfWeek: 4, label: 'Thứ 4' },
      { dayOfWeek: 5, label: 'Thứ 5' },
      { dayOfWeek: 6, label: 'Thứ 6' },
      { dayOfWeek: 7, label: 'Thứ 7' },
      { dayOfWeek: 8, label: 'Chủ nhật' }
    ];

    const normSlots = rawSlots.map((s, idx) => {
      const n = this._normalizeFixedSlot(s);
      const timeRange = (n.startTime && n.endTime)
        ? `${n.startTime}-${n.endTime}`
        : (n.startTime ? `Từ ${n.startTime}` : '');
      const rowKey = n.khungGio ? `${n.session}__${n.khungGio}` : `${n.session}__${timeRange || 'linhhoat'}`;
      const rowLabel = n.khungGio || timeRange || `Ca ${n.session.toLowerCase()}`;
      return { ...n, _idx: idx, _rowKey: rowKey, _rowLabel: rowLabel };
    });

    const sessions = ['Sáng', 'Chiều', 'Tối'];
    const dynamicRows = [];
    const hasAnySlots = normSlots.length > 0;

    sessions.forEach(sess => {
      const sessSlots = normSlots.filter(s => s.session === sess);
      // Tự động ẩn các buổi không có tiết học nào khi đã có dữ liệu
      if (hasAnySlots && sessSlots.length === 0) return;

      const seenKeys = new Map();
      sessSlots.forEach(s => {
        if (!seenKeys.has(s._rowKey)) {
          seenKeys.set(s._rowKey, {
            session: sess,
            rowKey: s._rowKey,
            label: s._rowLabel,
            sortTime: s.startTime || (s.periodStart ? `0${s.periodStart}:00` : '99:99'),
            startTime: s.startTime || '',
            endTime: s.endTime || ''
          });
        }
      });

      const sortedSessRows = Array.from(seenKeys.values()).sort((a, b) => a.sortTime.localeCompare(b.sortTime));
      if (sortedSessRows.length === 0) {
        dynamicRows.push({
          session: sess,
          rowKey: `${sess}__empty`,
          label: sess === 'Sáng' ? 'Ca sáng' : (sess === 'Chiều' ? 'Ca chiều' : 'Ca tối'),
          showSession: true,
          startTime: '',
          endTime: ''
        });
      } else {
        sortedSessRows.forEach((r, i) => {
          dynamicRows.push({ ...r, showSession: i === 0 });
        });
      }
    });

    const overlaps = this._findMatrixOverlaps(normSlots);
    const isEmpty = !hasAnySlots && !isPreview;

    return `
      <div class="tkb-matrix-wrap" style="${isEmpty ? 'opacity:0.55;' : ''}">
        <table class="tkb-matrix-table">
          <thead>
            <tr>
              <th style="width:125px;">Buổi / Khung giờ</th>
              ${days.map(d => `<th>${d.label}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${dynamicRows.map(r => `
              <tr>
                <td class="tkb-axis-col">
                  ${r.showSession ? `<div class="tkb-session-badge">${r.session}</div>` : ''}
                  <div style="font-size:0.78rem;">${r.label}</div>
                </td>
                ${days.map(d => {
      const cellSlots = normSlots.filter(s =>
        Number(s.dayOfWeek) === d.dayOfWeek &&
        s.session === r.session &&
        s._rowKey === r.rowKey
      );

      return `
                    <td class="tkb-matrix-cell ${!isPreview ? 'tkb-empty-cell-clickable' : ''}"
                        data-day="${d.dayOfWeek}" data-session="${r.session}"
                        data-start="${r.startTime || ''}" data-end="${r.endTime || ''}">
                      ${cellSlots.map(slot => {
        const hasOverlap = overlaps.has(slot._idx) || (slot.id && overlaps.has(slot.id));
        const typeClass = slot.scheduleType === 'Học thêm' ? 'tkb-cell-extra' : 'tkb-cell-school';
        const timeText = (slot.startTime && slot.endTime)
          ? `${slot.startTime}-${slot.endTime}`
          : (slot.startTime ? `Từ ${slot.startTime}` : (slot.khungGio || ''));
        const metaLine = [timeText, slot.room].filter(Boolean).join(' · ');
        const typeLabel = slot.scheduleType === 'Học thêm' ? 'Học thêm' : 'Lịch trường';
        return `
                          <div class="tkb-slot-pill ${typeClass} ${hasOverlap ? 'tkb-cell-conflict' : ''} ${!isPreview ? 'fixed-slot-clickable' : ''}"
                               ${!isPreview ? 'draggable="true"' : ''}
                               data-slot-id="${slot.id || ''}" title="${slot.subject} (${typeLabel})${metaLine ? ' - ' + metaLine : ''}. Bấm để sửa hoặc kéo để đổi lịch.">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                              <span style="font-weight:800;">${slot.subject}</span>
                              <span style="font-size:0.62rem;font-weight:700;opacity:0.85;">${typeLabel}</span>
                            </div>
                            ${metaLine ? `<div style="font-size:0.68rem;opacity:0.88;">${metaLine}</div>` : ''}
                          </div>
                        `;
      }).join('')}
                    </td>
                  `;
    }).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  },

  parseTimetableFile(file, isFixed) {
    const isExcel = /\.(xlsx|xls)$/i.test(file.name) ||
      file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.type === 'application/vnd.ms-excel';

    const reader = new FileReader();

    if (isExcel) {
      if (typeof window.XLSX === 'undefined') {
        this.showToast('Không thể tải thư viện đọc Excel (SheetJS). Vui lòng kiểm tra kết nối mạng.', 'error');
        return;
      }

      reader.onload = (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = window.XLSX.read(data, { type: 'array', codepage: 65001 });
          let allSlots = [];

          const targetSheetName = workbook.SheetNames.includes('Nhap_Lich_Hoc')
            ? 'Nhap_Lich_Hoc'
            : workbook.SheetNames[0];

          const sheet = workbook.Sheets[targetSheetName];
          const rows = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

          let headerIdx = -1;
          let colMap = {};
          for (let r = 0; r < Math.min(rows.length, 10); r++) {
            const row = (rows[r] || []).map(c => String(c || '').trim().toLowerCase());
            const thuIdx = row.findIndex(c => c === 'thu' || c === 'thứ');
            const monIdx = row.findIndex(c => c === 'mon_hoc' || c === 'môn học' || c === 'mon hoc');
            if (thuIdx !== -1 && monIdx !== -1) {
              headerIdx = r;
              colMap = {
                thu: thuIdx,
                buoi: row.findIndex(c => c === 'buoi' || c === 'buổi'),
                khung: row.findIndex(c => c.includes('khung_gio') || c.includes('tiết') || c.includes('giờ')),
                mon: monIdx,
                loai: row.findIndex(c => c === 'loai_lich' || c === 'loại lịch'),
                ghiChu: row.findIndex(c => c === 'ghi_chu' || c === 'ghi chú')
              };
              break;
            }
          }

          if (headerIdx !== -1) {
            for (let r = headerIdx + 1; r < rows.length; r++) {
              const row = rows[r] || [];
              const subject = String(row[colMap.mon] || '').trim();
              if (!subject) continue;

              const day = this._parseDayValue(row[colMap.thu]) || 2;
              const rawBuoi = colMap.buoi !== -1 ? String(row[colMap.buoi] || '').trim() : '';
              const khungGio = colMap.khung !== -1 ? String(row[colMap.khung] || '').trim() : '';
              const rawLoai = colMap.loai !== -1 ? String(row[colMap.loai] || '').trim() : '';
              const room = colMap.ghiChu !== -1 ? String(row[colMap.ghiChu] || '').trim() : '';

              let session = 'Sáng';
              if (/chiều/i.test(rawBuoi)) session = 'Chiều';
              else if (/tối/i.test(rawBuoi)) session = 'Tối';

              let periodStart = null;
              let periodEnd = null;
              let startTime = '';
              let endTime = '';
              let displayKhung = khungGio;

              const tietMatch = khungGio.match(/tiết\s*(\d+)(?:\s*[-~–]\s*(\d+))?/i);
              if (tietMatch) {
                periodStart = Math.min(5, Math.max(1, parseInt(tietMatch[1], 10)));
                periodEnd = Math.min(5, Math.max(periodStart, parseInt(tietMatch[2] || tietMatch[1], 10)));
                const parsedTime = this._parseTimeRange(khungGio, true);
                if (parsedTime.matched) {
                  startTime = parsedTime.start;
                  endTime = parsedTime.end;
                }
              } else {
                const parsedTime = this._parseTimeRange(khungGio, true);
                if (parsedTime.matched) {
                  startTime = parsedTime.start;
                  endTime = parsedTime.end;
                  displayKhung = endTime ? `${startTime}-${endTime}` : `Từ ${startTime}`;
                }
                if (startTime) {
                  const [sh, sm] = startTime.split(':').map(Number);
                  const [eh, em] = (endTime || startTime).split(':').map(Number);
                  const sMins = (sh || 0) * 60 + (sm || 0);
                  const eMins = (eh || 0) * 60 + (em || 0);
                  if (sMins >= 17 * 60 || eMins > 17 * 60 + 15 || /tối/i.test(rawBuoi)) {
                    session = 'Tối';
                  } else if (sMins >= 12 * 60 || /chiều/i.test(rawBuoi)) {
                    session = 'Chiều';
                  }
                }
              }

              const scheduleType = /học thêm/i.test(rawLoai) ? 'Học thêm' : 'Lịch trường';

              allSlots.push(this._normalizeFixedSlot({
                dayOfWeek: day,
                session,
                periodStart,
                periodEnd,
                startTime,
                endTime,
                khungGio: displayKhung || '',
                subject,
                scheduleType,
                room,
                isFixed: true
              }));
            }
          } else {
            allSlots = this._extractSlotsFromRows(rows, isFixed).map(s => this._normalizeFixedSlot(s));
          }

          if (allSlots.length === 0) {
            this.showToast(`Không tìm thấy dữ liệu thời khóa biểu hợp lệ trong file "${file.name}".`, 'warning');
          }
          this.showTimetableReviewModal(allSlots, isFixed, file.name);
        } catch (err) {
          console.error('Excel parse error:', err);
          this.showToast(`Lỗi đọc file Excel "${file.name}": ${err.message}`, 'error');
        }
      };

      reader.onerror = () => {
        this.showToast(`Không thể đọc file "${file.name}".`, 'error');
      };

      reader.readAsArrayBuffer(file);
      return;
    }

    reader.onload = (e) => {
      let text = e.target.result || '';
      if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
      text = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

      const slots = [];
      try {
        const parsed = JSON.parse(text);
        const items = Array.isArray(parsed) ? parsed : (parsed.timetable || parsed.slots || []);
        items.forEach(item => {
          const sub = (item.subject || item.title || item.name || '').trim();
          if (sub) {
            slots.push(this._normalizeFixedSlot({
              dayOfWeek: Number(item.dayOfWeek || item.day || 2),
              startTime: item.startTime || item.start || "07:30",
              endTime: item.endTime || item.end || "09:00",
              subject: sub,
              room: item.room || "",
              scheduleType: item.scheduleType || "Lịch trường",
              isFixed: true
            }));
          }
        });
        if (slots.length > 0) {
          this.showTimetableReviewModal(slots, isFixed, file.name);
          return;
        }
      } catch (err) { }

      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const rows = lines.map(l => l.split(/[,;\t|]/).map(p => p.trim()));
      const extracted = this._extractSlotsFromRows(rows, isFixed).map(s => this._normalizeFixedSlot(s));
      if (extracted.length === 0) {
        this.showToast(`Không tìm thấy dòng dữ liệu hợp lệ trong file "${file.name}".`, 'warning');
      }
      this.showTimetableReviewModal(extracted, isFixed, file.name);
    };

    reader.onerror = () => {
      this.showToast(`Không thể đọc file "${file.name}".`, 'error');
    };
    reader.readAsText(file, 'UTF-8');
  },

  _formatActivityTimeLabel(slot) {
    const start = (slot?.startTime || '').trim();
    const end = (slot?.endTime || '').trim();
    if (start && end) return `${start} - ${end}`;
    if (start) return `Từ ${start}`;
    return '';
  },

  showTimetableReviewModal(initialSlots, isFixed, fileName) {
    const container = document.getElementById('modal-container');
    if (!container) return;

    const workingSlots = Array.isArray(initialSlots) ? initialSlots.map(s => this._normalizeFixedSlot(s)) : [];
    const overlaps = this._findMatrixOverlaps(workingSlots);

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content spacious-modal" style="max-width:960px;width:95%;">
          <div class="modal-header">
            <h3>Xem Trước Thời Khóa Biểu (Thứ 2 – Chủ Nhật)</h3>
            <button class="modal-close-btn" id="close-review-modal">✕</button>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
              <div style="font-size:0.85rem;color:var(--text-secondary);">
                Đã đọc <strong>${workingSlots.length}</strong> mục từ file <strong>${fileName}</strong>.
              </div>
              <div style="display:flex;gap:0.5rem;font-size:0.75rem;">
                <span class="badge" style="background:#ecfdf5;color:#065f46;border:1px solid #6ee7b7;">Lịch trường</span>
                <span class="badge" style="background:#eff6ff;color:#1e40af;border:1px solid #93c5fd;">Học thêm</span>
              </div>
            </div>

            ${overlaps.size > 0 ? `
              <div style="padding:0.75rem 1rem;border-radius:12px;background:#fef2f2;border:1.5px solid #ef4444;color:#991b1b;font-size:0.85rem;font-weight:700;">
                Cảnh báo: Phát hiện có môn học bị trùng tiết hoặc trùng khung giờ (đang được tô đỏ trên lưới bên dưới).
              </div>
            ` : ''}

            ${this._renderFixedMatrixHTML(workingSlots, { isPreview: true })}

            <div style="background:var(--surface-muted);padding:0.85rem;border-radius:12px;">
              <div style="font-size:0.85rem;font-weight:700;color:var(--text-main);margin-bottom:0.5rem;">
                Phương thức áp dụng vào thời khóa biểu:
              </div>
              <div style="display:flex;flex-direction:column;gap:0.4rem;font-size:0.85rem;">
                <label style="display:flex;align-items:center;gap:0.5rem;cursor:pointer;">
                  <input type="radio" name="saveMode" value="replace" checked>
                  <span><strong>Thay thế toàn bộ</strong> lịch học cố định hiện tại</span>
                </label>
                <label style="display:flex;align-items:center;gap:0.5rem;cursor:pointer;">
                  <input type="radio" name="saveMode" value="append">
                  <span><strong>Cộng thêm vào</strong> lịch học cố định hiện tại</span>
                </label>
              </div>
            </div>

            <div style="display:flex;gap:0.75rem;justify-content:flex-end;flex-wrap:wrap;">
              <button class="btn btn-secondary" id="btn-cancel-preview">Hủy Bỏ</button>
              <button class="btn btn-primary" id="btn-confirm-save-preview" ${workingSlots.length === 0 ? 'disabled' : ''}>
                Lưu Vào Thời Khóa Biểu
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    container.querySelector('#close-review-modal').onclick = () => { container.innerHTML = ''; };
    container.querySelector('#btn-cancel-preview').onclick = () => { container.innerHTML = ''; };
    container.querySelector('#btn-confirm-save-preview').onclick = () => {
      if (workingSlots.length === 0) return;
      const saveMode = container.querySelector('input[name="saveMode"]:checked')?.value || 'replace';
      store.setTimetableSlots(workingSlots, true, saveMode);
      container.innerHTML = '';
      UI.showToast(`Đã lưu ${workingSlots.length} mục vào Lịch học cố định!`, 'success');
      UI.render();
    };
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
          this.showToast(energy === 'low' ? 'Đã chọn: Ít năng lượng ' : 'Đã chọn: Năng lượng tốt ', 'success');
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

    // Shortcut: Báo cáo sức khỏe -> chuyển thẳng tab Sức khỏe & Giấc ngủ
    const btnNavHealth = document.getElementById('topbar-nav-health');
    if (btnNavHealth) {
      btnNavHealth.addEventListener('click', () => {
        this.switchTab('health');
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
      if (avatarEl) avatarEl.textContent = '';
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

  // ---------------- BEDTIME REMINDER TICKER & ALARM MODAL ----------------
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

      if (diffMs <= 0 && diffMs > -7200000) {
        if (clockEl) {
          clockEl.textContent = "00:00:00 - ĐÃ ĐẾN GIỜ ĐI NGỦ!";
          clockEl.style.color = "#dc2626";
        }
        if (reminderCard) reminderCard.classList.add('sleep-alarm-active');

        // Bật chuông ru ngủ looping và hiện modal cảnh báo nếu chưa tắt / snooze
        if (!this.bedtimeAlarmRinging && !this.bedtimeSnoozed) {
          this.bedtimeAlarmRinging = true;
          playBedtimeAlarmChime();
          this.showBedtimeAlarmModal(sleepTimeStr);
        }
      } else {
        if (reminderCard) reminderCard.classList.remove('sleep-alarm-active');
        const absDiff = Math.max(0, diffMs);
        const hours = Math.floor(absDiff / 3600000);
        const mins = Math.floor((absDiff % 3600000) / 60000);
        const secs = Math.floor((absDiff % 60000) / 1000);
        if (clockEl) {
          clockEl.textContent = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
          clockEl.style.color = "var(--primary-600)";
        }
      }
    }, 1000);
  },

  showBedtimeAlarmModal(sleepTimeStr) {
    const existing = document.getElementById('bedtime-alarm-modal');
    if (existing) return;

    const modal = document.createElement('div');
    modal.id = 'bedtime-alarm-modal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="modal-content" style="max-width: 440px; text-align: center; border: 3px solid #ef4444; box-shadow: 0 10px 30px rgba(239,68,68,0.25);">
        <div style="font-size: 3.25rem; margin-bottom: 0.5rem; animation: bunnyBounce 1.5s infinite;"></div>
        <h2 style="color: #b91c1c; font-size: 1.35rem; font-weight: 800; margin-bottom: 0.5rem;">
          ĐÃ ĐẾN GIỜ ĐI NGỦ! (${sleepTimeStr || '23:00'})
        </h2>
        <p style="color: var(--text-secondary); font-size: 0.88rem; line-height: 1.5; margin-bottom: 1.5rem;">
          Đã tới mốc giờ ngủ mục tiêu bạn tự đặt để bảo vệ tế bào não và thể trạng. Hãy lưu lại bài học, gác lại màn hình và lên giường thư giãn đi ngủ nhé!
        </p>
        <div style="display: flex; flex-direction: column; gap: 0.65rem;">
          <button class="btn btn-primary btn-lg" id="btn-turn-off-bedtime-alarm" style="width: 100%; justify-content: center; background: #059669; border-color: #059669; min-height: 44px;">
             Tắt chuông & Đi ngủ ngay
          </button>
          <button class="btn btn-outline" id="btn-snooze-bedtime-alarm" style="width: 100%; justify-content: center; min-height: 44px;">
             Báo lại sau 10 phút (Snooze)
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('#btn-turn-off-bedtime-alarm').onclick = () => {
      stopBedtimeAlarmChime();
      this.bedtimeAlarmRinging = false;
      this.bedtimeSnoozed = false;
      modal.remove();
      this.showToast('Chúc bạn có một giấc ngủ thật ngon và trọn vẹn! ', 'success');
    };

    modal.querySelector('#btn-snooze-bedtime-alarm').onclick = () => {
      stopBedtimeAlarmChime();
      this.bedtimeAlarmRinging = false;
      this.bedtimeSnoozed = true;
      modal.remove();
      setTimeout(() => {
        this.bedtimeSnoozed = false;
      }, 10 * 60 * 1000);
      this.showToast('Đã tạm hoãn: Chuông nhắc ngủ sẽ reo lại sau 10 phút!', 'info');
    };
  },

  // ---------------- MAIN ROUTER RENDER ----------------
  render() {
    const container = document.getElementById('app-main-content');
    if (!container) return;

    const state = store.getState();

    if (!state.isLoggedIn) {
      container.innerHTML = `
        <div style="text-align:center;padding:5rem 1rem;max-width:520px;margin:0 auto;">
          <div style="font-size:3.5rem;margin-bottom:1rem;animation:bunnyBounce 2.5s infinite;"></div>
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

    const currentHour = new Date().getHours();
    const timeGreeting = (currentHour >= 5 && currentHour < 12)
      ? 'Chào buổi sáng! Một khởi đầu nhẹ nhàng sẽ giúp bạn học tập thật hiệu quả.'
      : (currentHour >= 12 && currentHour < 18)
        ? 'Chào buổi chiều! Đừng quên uống nước và giữ nhịp học đều đặn nhé.'
        : 'Buổi tối rồi! Học tập vừa sức và nhớ đi ngủ đúng giờ để bảo vệ sức khỏe nha.';

    const bunnyMood = (!isLowEnergy && activeTasks.length === 0)
      ? 'celebrating'
      : (isLowEnergy ? 'relaxed' : 'energetic');

    const getSubjectPastelStyle = (subj) => {
      const palettes = [
        'background:#d1fae5;color:#065f46;border-color:#a7f3d0;',
        'background:#e0f2fe;color:#0369a1;border-color:#bae6fd;',
        'background:#fef3c7;color:#92400e;border-color:#fde68a;',
        'background:#fce7f3;color:#9d174d;border-color:#fbcfe8;'
      ];
      const str = String(subj || 'Môn học');
      let hash = 0;
      for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) % palettes.length;
      return palettes[Math.abs(hash) % palettes.length];
    };

    const bunnyEyesAndMouthSvg = bunnyMood === 'celebrating'
      ? `
        <path d="M 55,88 Q 62,80 69,88" fill="none" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
        <path d="M 91,88 Q 98,80 105,88" fill="none" stroke="#1e293b" stroke-width="3" stroke-linecap="round"/>
        <circle cx="48" cy="100" r="10" fill="#fda4af" opacity="0.75"/>
        <circle cx="112" cy="100" r="10" fill="#fda4af" opacity="0.75"/>
        <polygon points="80,96 76,92 84,92" fill="#f43f5e"/>
        <path d="M 73,99 Q 80,108 87,99 Z" fill="#fb7185" stroke="#e11d48" stroke-width="1.5"/>
      `
      : bunnyMood === 'relaxed'
        ? `
          <path d="M 55,89 Q 62,93 69,89" fill="none" stroke="#334155" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M 91,89 Q 98,93 105,89" fill="none" stroke="#334155" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="50" cy="101" r="8" fill="#fca5a5" opacity="0.5"/>
          <circle cx="110" cy="101" r="8" fill="#fca5a5" opacity="0.5"/>
          <polygon points="80,96 76,92 84,92" fill="#f43f5e"/>
          <ellipse cx="80" cy="103" rx="4.5" ry="5.5" fill="#fda4af" stroke="#e11d48" stroke-width="1.5"/>
        `
        : `
          <circle cx="62" cy="88" r="5.5" fill="#1e293b"/>
          <circle cx="64" cy="85.5" r="2" fill="#ffffff"/>
          <circle cx="98" cy="88" r="5.5" fill="#1e293b"/>
          <circle cx="100" cy="85.5" r="2" fill="#ffffff"/>
          <circle cx="50" cy="102" r="9" fill="#fca5a5" opacity="0.65"/>
          <circle cx="110" cy="102" r="9" fill="#fca5a5" opacity="0.65"/>
          <polygon points="80,97 76,93 84,93" fill="#f43f5e"/>
          <path d="M 74,99 Q 80,105 86,99" fill="none" stroke="#e11d48" stroke-width="2.2" stroke-linecap="round"/>
        `;

    container.innerHTML = `
      <div class="dashboard-view" style="display:flex;flex-direction:column;gap:1.75rem;">

        <!-- 1. KHUNG CON THỎ DỄ THƯƠNG NHẮC NHỞ HỌC TẬP VÀ SỨC KHỎE (THAY THẾ CHATBOT) -->
        <div class="bunny-companion-card" id="bunny-companion-widget" style="border-radius:20px;">
          <div class="bunny-companion-avatar">
            <svg viewBox="0 0 160 160" width="96" height="96" xmlns="http://www.w3.org/2000/svg">
              <ellipse cx="54" cy="40" rx="14" ry="32" fill="#ffffff" stroke="#f9a8d4" stroke-width="2"/>
              <ellipse cx="54" cy="42" rx="7" ry="22" fill="#fbcfe8"/>
              <ellipse cx="106" cy="40" rx="14" ry="32" fill="#ffffff" stroke="#f9a8d4" stroke-width="2"/>
              <ellipse cx="106" cy="42" rx="7" ry="22" fill="#fbcfe8"/>
              <circle cx="80" cy="92" r="48" fill="${bunnyMood === 'relaxed' ? '#fefce8' : '#ffffff'}" stroke="#fbcfe8" stroke-width="2"/>
              ${bunnyEyesAndMouthSvg}
              <circle cx="68" cy="126" r="8" fill="#ffffff" stroke="#fbcfe8" stroke-width="1.5"/>
              <circle cx="92" cy="126" r="8" fill="#ffffff" stroke="#fbcfe8" stroke-width="1.5"/>
              <path d="M 80,126 Q 80,112 80,108" stroke="#10b981" stroke-width="3" stroke-linecap="round"/>
              <path d="M 80,114 Q 70,108 72,118 Q 78,118 80,116" fill="#10b981"/>
              <path d="M 80,111 Q 90,105 88,115 Q 82,115 80,113" fill="#34d399"/>
            </svg>
          </div>

          <div class="bunny-speech-bubble" style="border-radius:18px;">
            <div class="bunny-speech-header">
              <span class="bunny-speech-name">Thỏ Trắng EcoStudy</span>
              <span class="badge ${isLowEnergy ? 'badge-warning' : 'badge-success'}">
                ${isLowEnergy ? 'Chế độ Ít năng lượng' : 'Chế độ Năng lượng tốt'}
              </span>
            </div>
            
            <div style="font-size:0.84rem;color:#047857;font-weight:600;margin-bottom:0.45rem;">
              ${timeGreeting}
            </div>

            <div class="bunny-speech-message" id="bunny-speech-content">
              ${!isLowEnergy ? `
                ${activeTasks.length > 0 ? `
                  <p>Hôm nay có những hoạt động, bài tập cần giải quyết:</p>
                  <ul style="margin:0.4rem 0 0.4rem 1.25rem;padding:0;">
                    ${activeTasks.slice(0, 5).map(t => `
                      <li style="margin-bottom:0.35rem;">
                        <strong>${t.title}</strong>
                        <span class="subject-pastel-badge" style="margin-left:4px;${getSubjectPastelStyle(t.subject)}">${t.subject || 'Môn học'}</span>
                        ${Number(t.estimatedMinutes) > 0 ? `<span style="font-size:0.82rem;color:var(--text-muted);margin-left:4px;">${Number(t.estimatedMinutes)} phút</span>` : ''}
                        ${this.getDeadlineProximityClass(t.deadline) === 'deadline-urgent' ? '<span class="badge badge-alert" style="margin-left:4px;font-size:0.68rem;">Gấp</span>' : ''}
                      </li>
                    `).join('')}
                  </ul>
                  ${activeTasks.length > 5 ? `<div style="font-size:0.8rem;color:var(--text-muted);">...và ${activeTasks.length - 5} nhiệm vụ khác trong Quản lý học tập.</div>` : ''}
                ` : `
                  <p style="font-size:1.05rem;font-weight:700;color:#047857;">Bạn giỏi lắm, nghỉ ngơi thôi thôi!</p>
                  <p style="margin-top:0.25rem;font-size:0.85rem;color:var(--text-secondary);">Bạn đã giải quyết xong hết các bài tập rồi. Hãy thư giãn mắt và đi ngủ đúng giờ nhé! </p>
                `}
              ` : `
                <p>Có vẻ như hôm nay bạn khá ít năng lượng, tôi sẽ chọn những hoạt động được ưu tiên cho bạn làm trước nhé:</p>
                ${urgentTasks.length > 0 ? `
                  <ul style="margin:0.4rem 0 0.4rem 1.25rem;padding:0;">
                    ${urgentTasks.map(t => `
                      <li style="margin-bottom:0.25rem;color:#b91c1c;">
                        <strong>${t.title}</strong>- Hạn nộp: ${t.deadline} ( Ưu tiên làm trước ngay)
                      </li>
                    `).join('')}
                  </ul>
                ` : activeTasks.length > 0 ? `
                  <ul style="margin:0.4rem 0 0.4rem 1.25rem;padding:0;">
                    ${activeTasks.slice(0, 2).map(t => `
                      <li style="margin-bottom:0.25rem;">
                        <strong>${t.title}</strong>(Bài tập cần ưu tiên trước)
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
                <span>${conflicts.length > 0 ? '' : ''}</span>
                Mục Trùng: ${conflicts.length > 0 ? 'Bạn có lịch trùng hãy sắp xếp lại!' : 'Không có lịch học bị trùng giờ trong tuần'}
              </h3>
              <p style="font-size:0.82rem;color:var(--text-secondary);margin-top:2px;">
                ${conflicts.length > 0 ? `Phát hiện <strong>${conflicts.length} ca học/hoạt động trùng nhau trong ngày</strong>. Các ô bị trùng đang nhấp nháy đỏ dưới bảng.` : 'Hệ thống AI theo dõi và quét toàn bộ các ca học cố định và hoạt động khác.'}
              </p>
            </div>

            ${conflicts.length > 0 ? `
              <button class="btn btn-primary btn-sm" id="btn-goto-conflict" style="background:#ef4444;border-color:#dc2626;">
                 Đi Đến Lịch Trùng
              </button>
            ` : ''}
          </div>
        </div>

        <!-- 3. HAI KHUNG THỜI KHÓA BIỂU -->
        <div id="timetable-section" style="display:flex;flex-direction:column;gap:2rem;">
          
          <!-- THỜI KHÓA BIỂU 1: LỊCH HỌC CỐ ĐỊNH (DẠNG LƯỚI MA TRẬN) -->
          <div class="card" style="border-top:4px solid #10b981;">
            <div class="card-header" style="flex-wrap:wrap;gap:1rem;">
              <div>
                <h3 style="color:#047857;">
                  Thời Khóa Biểu: Lịch Học Cố Định
                </h3>
                <p>Bấm trực tiếp vào bất kỳ ô nào trên lưới để thêm nhanh, sửa hoặc xóa môn học</p>
              </div>

              <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                <a href="EcoStudy_TKB_Mau-v2.xlsx" download="EcoStudy_TKB_Mau-v2.xlsx" class="btn btn-outline btn-sm" style="text-decoration:none;">
                  Tải file Excel mẫu
                </a>

                <input type="file" id="ai-fixed-file-input" accept=".csv,.xlsx,.xls,.txt,.json" style="display:none;">
                <button class="btn btn-secondary btn-sm" id="btn-upload-fixed-file" title="Nhập file dữ liệu Excel (.xlsx)">
                  Nhập File Dữ Liệu
                </button>

                <button class="btn btn-primary btn-sm" id="btn-add-fixed-slot">
                  Thêm Lịch Cố Định
                </button>

                <button class="btn btn-outline btn-sm" id="btn-dedup-timetable" title="Xóa các môn học/nhiệm vụ bị trùng lặp y hệt nhau">
                  Dọn dẹp trùng lặp
                </button>

                <button class="btn btn-outline btn-sm" id="btn-delete-fixed-slots" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);" title="Quản lý và xóa các ca học cố định">
                  Xóa
                </button>

                <button class="btn btn-outline btn-sm" id="btn-clear-all-fixed" style="color:#dc2626;border-color:rgba(220,38,38,0.5);" title="Xóa toàn bộ Thời Khóa Biểu Cố Định">
                  Xóa tất cả
                </button>
              </div>
            </div>

            <!-- Legend -->
            <div style="display:flex;gap:0.6rem;font-size:0.75rem;align-items:center;flex-wrap:wrap;margin:0.35rem 0;">
              <span class="badge" style="background:#ecfdf5;color:#065f46;border:1px solid #93e4c3ff;">Lịch trường</span>
              <span class="badge" style="background:#eff6ff;color:#1e40af;border:1px solid #e49ddeff;">Học thêm</span>
            </div>

            ${fixedClasses.length === 0 ? `
              <div class="tkb-empty-guide">
                <div style="font-weight:800;font-size:0.9rem;color:#065f46;margin-bottom:0.4rem;">
                  Chưa có lịch học cố định — 3 bước thiết lập nhanh:
                </div>
                <ol style="margin:0 0 0 1.25rem;padding:0;font-size:0.83rem;color:var(--text-secondary);line-height:1.6;">
                  <li>Tải file Excel mẫu (<code>EcoStudy_TKB_Mau-v2.xlsx</code>).</li>
                  <li>Điền lịch rồi bấm <strong>"Nhập File Dữ Liệu"</strong> (hoặc bấm trực tiếp vào ô bên dưới để thêm từng buổi).</li>
                  <li>Xem trước trên lưới và bấm <strong>Lưu</strong>.</li>
                </ol>
              </div>
            ` : ''}

            ${this._renderFixedMatrixHTML(fixedClasses, { isPreview: false })}
          </div>

          <!-- THỜI KHÓA BIỂU 2: CÁC HOẠT ĐỘNG KHÁC (HỌC Ở NHÀ HOẶC HOẠT ĐỘNG TRÊN TRƯỜNG) - ĐƯỢC ĐẶT Ở DƯỚI -->
          <div class="card" style="border-top:4px solid #10b981;">
            <div class="card-header" style="flex-wrap:wrap;gap:1rem;">
              <div>
                <h3 style="display:flex;align-items:center;gap:0.5rem;color:#047857;">
                  Thời Khóa Biểu: Các Hoạt Động Khác
                </h3>
                <p>Dành để học ở nhà hoặc cho các hoạt động trên trường (Bấm vào ô để sửa hạn chót deadline)</p>
              </div>

              <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                <button class="btn btn-primary btn-sm" id="btn-add-other-task">
                  Thêm Nhiệm Vụ
                </button>

                <button class="btn btn-outline btn-sm" id="btn-delete-other-tasks" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);" title="Quản lý và xóa các nhiệm vụ">
                  Xóa
                </button>

                <button class="btn btn-outline btn-sm" id="btn-clear-all-other" style="color:#dc2626;border-color:rgba(220,38,38,0.5);" title="Xóa toàn bộ Thời Khóa Biểu: Các Hoạt Động Khác">
                  Xóa tất cả
                </button>
              </div>
            </div>

            <!-- Status indicator for Other Activities AI upload -->
            <div id="ai-other-status" style="display:none;margin:0.5rem 0;padding:0.6rem 0.9rem;border-radius:var(--radius-sm);background:#ecfdf5;color:#047857;font-size:0.85rem;font-weight:600;">
               AI đang quét ảnh/file và phân loại bài tập tự học...
            </div>

            <!-- Color Legend -->
            <div style="display:flex;gap:0.6rem;font-size:0.75rem;align-items:center;flex-wrap:wrap;margin:0.5rem 0;">
              <span class="badge deadline-urgent">Cách 1-2 ngày (Ưu tiên)</span>
              <span class="badge deadline-warning">Cách 3-5 ngày</span>
              <span class="badge deadline-normal">Trên 5 ngày</span>
            </div>

            <!-- Weekly 7-column timetable grid with mobile scroll wrapper -->
            <div class="timetable-scroll-wrapper">
              <div class="weekly-timetable-grid" style="display:grid;grid-template-columns:repeat(7, 1fr);gap:0.75rem;min-width:680px;margin-top:0.5rem;">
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
        const timeLabel = this._formatActivityTimeLabel(slot);
        return `
                            <div class="slot-card clickable-slot ${deadlineColorClass} ${isConflict ? 'slot-conflict-blink' : ''}" 
                                 data-slot-id="${slot.id}" data-task-id="${slot.linkedTaskId || ''}"
                                 title="Bấm để cập nhật thời hạn cuối deadline hoặc xóa"
                                 style="cursor:pointer;padding:0.6rem;border-radius:var(--radius-sm);transition:transform 0.2s;">
                              ${timeLabel ? `<div class="slot-time" style="font-size:0.72rem;font-weight:700;">${timeLabel}</div>` : ''}
                              <div class="slot-title" style="font-size:0.82rem;font-weight:800;${timeLabel ? 'margin-top:2px;' : ''}">${slot.subject}</div>
                              ${slot.deadline ? `<div style="font-size:0.7rem;margin-top:3px;opacity:0.85;">Hạn: ${slot.deadline}</div>` : ''}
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

    // 2. Click & Drag on slot pill in "Lịch học cố định"
    let draggedSlotId = null;
    container.querySelectorAll('.fixed-slot-clickable').forEach(slotEl => {
      slotEl.addEventListener('click', (e) => {
        e.stopPropagation();
        const slotId = slotEl.getAttribute('data-slot-id');
        const slot = (state.data.timetable || []).find(s => s.id === slotId);
        if (slot) {
          this.showFixedSlotEditModal(slot);
        }
      });

      slotEl.addEventListener('dragstart', (e) => {
        draggedSlotId = slotEl.getAttribute('data-slot-id');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', draggedSlotId || '');
        }
      });
    });

    // 2b. Click or Drop on any matrix cell -> Thêm nhanh hoặc kéo/đổi ca học
    container.querySelectorAll('.tkb-empty-cell-clickable').forEach(cellEl => {
      cellEl.addEventListener('click', () => {
        const dayOfWeek = Number(cellEl.getAttribute('data-day') || 2);
        const session = cellEl.getAttribute('data-session') || 'Sáng';
        this.showScheduleSlotModal({ isFixed: true, dayOfWeek, session });
      });

      cellEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        cellEl.style.background = 'rgba(16, 185, 129, 0.14)';
      });

      cellEl.addEventListener('dragleave', () => {
        cellEl.style.background = '';
      });

      cellEl.addEventListener('drop', (e) => {
        e.preventDefault();
        cellEl.style.background = '';
        const slotId = draggedSlotId || e.dataTransfer?.getData('text/plain');
        if (!slotId) return;
        const targetDay = Number(cellEl.getAttribute('data-day') || 2);
        const targetSession = cellEl.getAttribute('data-session') || 'Sáng';
        const targetStart = cellEl.getAttribute('data-start');
        const targetEnd = cellEl.getAttribute('data-end');

        const updates = { dayOfWeek: targetDay, session: targetSession };
        if (targetStart && targetEnd) {
          updates.startTime = targetStart;
          updates.endTime = targetEnd;
        }
        store.updateScheduleSlot(slotId, updates);
        draggedSlotId = null;
        this.showToast(`Đã chuyển ca học sang ${targetDay === 8 ? 'Chủ nhật' : 'Thứ ' + targetDay} (${targetSession})!`, 'success');
        this.render();
      });
    });

    // 3. Button "Đi đến lịch trùng"
    const gotoConflictBtn = container.querySelector('#btn-goto-conflict');
    if (gotoConflictBtn) {
      gotoConflictBtn.addEventListener('click', () => {
        const blinking = container.querySelector('.slot-conflict-blink, .tkb-cell-conflict');
        if (blinking) {
          blinking.scrollIntoView({ behavior: 'smooth', block: 'center' });
          blinking.classList.add('flash-highlight');
          setTimeout(() => blinking.classList.remove('flash-highlight'), 1200);
        }
      });
    }

    // 4. LỊCH HỌC CỐ ĐỊNH - Upload File Dữ Liệu
    const btnFixedFile = container.querySelector('#btn-upload-fixed-file');
    const inputFixedFile = container.querySelector('#ai-fixed-file-input');
    if (btnFixedFile && inputFixedFile) {
      btnFixedFile.onclick = () => inputFixedFile.click();
      inputFixedFile.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        this.parseTimetableFile(file, true);
        inputFixedFile.value = '';
      };
    }

    // 5. LỊCH HỌC CỐ ĐỊNH - Thêm ca học
    const btnAddFixed = container.querySelector('#btn-add-fixed-slot');
    if (btnAddFixed) {
      btnAddFixed.onclick = () => this.showScheduleSlotModal({ isFixed: true });
    }

    // 5b. LỊCH HỌC CỐ ĐỊNH - Dọn dẹp trùng lặp
    const btnDedup = container.querySelector('#btn-dedup-timetable');
    if (btnDedup) {
      btnDedup.onclick = () => {
        const removed = store.deduplicateUserData();
        this.showToast(
          removed > 0
            ? `Đã dọn dẹp ${removed} mục bị trùng lặp trong lịch học và nhiệm vụ!`
            : 'Không phát hiện mục nào bị trùng lặp.',
          removed > 0 ? 'success' : 'info'
        );
        this.render();
      };
    }

    // 6. LỊCH HỌC CỐ ĐỊNH - Xóa ca học
    const btnDelFixed = container.querySelector('#btn-delete-fixed-slots');
    if (btnDelFixed) {
      btnDelFixed.onclick = () => this.showDeleteFixedSlotsModal();
    }

    // 6b. LỊCH HỌC CỐ ĐỊNH - Xóa tất cả
    const btnClearAllFixed = container.querySelector('#btn-clear-all-fixed');
    if (btnClearAllFixed) {
      btnClearAllFixed.onclick = async () => {
        if (confirm('Bạn có chắc chắn muốn xóa toàn bộ Thời Khóa Biểu Cố Định không? (Các Hoạt Động Khác sẽ được giữ nguyên)')) {
          await store.clearTimetableByType(true);
          this.showToast('Đã xóa toàn bộ Thời Khóa Biểu Cố Định.', 'info');
          this.render();
        }
      };
    }

    // 7. CÁC HOẠT ĐỘNG KHÁC - Thêm nhiệm vụ
    const btnAddOther = container.querySelector('#btn-add-other-task');
    if (btnAddOther) {
      btnAddOther.onclick = () => this.showFullTaskModal();
    }

    // 8. CÁC HOẠT ĐỘNG KHÁC - Xóa nhiệm vụ
    const btnDelOther = container.querySelector('#btn-delete-other-tasks');
    if (btnDelOther) {
      btnDelOther.onclick = () => this.showDeleteTasksModal();
    }

    // 8b. CÁC HOẠT ĐỘNG KHÁC - Xóa tất cả
    const btnClearAllOther = container.querySelector('#btn-clear-all-other');
    if (btnClearAllOther) {
      btnClearAllOther.onclick = async () => {
        if (confirm('Bạn có chắc chắn muốn xóa toàn bộ Thời Khóa Biểu: Các Hoạt Động Khác không? (Lịch Học Cố Định sẽ được giữ nguyên)')) {
          await store.clearTimetableByType(false);
          this.showToast('Đã xóa toàn bộ Thời Khóa Biểu: Các Hoạt Động Khác.', 'info');
          this.render();
        }
      };
    }
  },

  // Modal Chỉnh sửa / Xóa Ca học cố định
  showFixedSlotEditModal(slot) {
    const container = document.getElementById('modal-container');
    if (!container) return;

    const norm = this._normalizeFixedSlot(slot);
    let selectedScheduleType = norm.scheduleType || 'Lịch trường';

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:460px;">
          <div class="modal-header">
            <h3>Chỉnh Sửa Lịch Học Cố Định</h3>
            <button class="modal-close-btn" id="close-fixed-modal">✕</button>
          </div>
          <form id="fixed-edit-form">
            <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.35rem;">Loại lịch:</label>
                <div class="tkb-segmented-control" id="fixed-edit-type-seg">
                  <button type="button" class="tkb-seg-btn ${selectedScheduleType === 'Lịch trường' ? 'active' : ''}" data-type="Lịch trường">Lịch trường</button>
                  <button type="button" class="tkb-seg-btn ${selectedScheduleType === 'Học thêm' ? 'active' : ''}" data-type="Học thêm">Học thêm</button>
                </div>
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Môn học / Lớp học:</label>
                <input type="text" class="input-field" id="fixed-subject" value="${slot.subject}" required>
              </div>
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Thứ:</label>
                  <select class="input-field" id="fixed-day">
                    <option value="2" ${Number(slot.dayOfWeek) === 2 ? 'selected' : ''}>Thứ 2</option>
                    <option value="3" ${Number(slot.dayOfWeek) === 3 ? 'selected' : ''}>Thứ 3</option>
                    <option value="4" ${Number(slot.dayOfWeek) === 4 ? 'selected' : ''}>Thứ 4</option>
                    <option value="5" ${Number(slot.dayOfWeek) === 5 ? 'selected' : ''}>Thứ 5</option>
                    <option value="6" ${Number(slot.dayOfWeek) === 6 ? 'selected' : ''}>Thứ 6</option>
                    <option value="7" ${Number(slot.dayOfWeek) === 7 ? 'selected' : ''}>Thứ 7</option>
                    <option value="8" ${Number(slot.dayOfWeek) === 8 ? 'selected' : ''}>Chủ Nhật</option>
                  </select>
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Buổi:</label>
                  <select class="input-field" id="fixed-session">
                    <option value="Sáng" ${norm.session === 'Sáng' ? 'selected' : ''}>Sáng</option>
                    <option value="Chiều" ${norm.session === 'Chiều' ? 'selected' : ''}>Chiều</option>
                    <option value="Tối" ${norm.session === 'Tối' ? 'selected' : ''}>Tối</option>
                  </select>
                </div>
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Tiết / Khung giờ (tùy chọn):</label>
                <input type="text" class="input-field" id="fixed-khung" value="${norm.khungGio || `${norm.startTime}-${norm.endTime}`}" placeholder="Tiết 1-2 hoặc 07:30-09:00">
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Phòng học / Ghi chú:</label>
                <input type="text" class="input-field" id="fixed-room" value="${slot.room || ''}" placeholder="Phòng 204, Trung tâm...">
              </div>
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ bắt đầu (không bắt buộc):</label>
                  <input type="time" class="input-field" id="fixed-start" value="${slot.startTime || ''}">
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ kết thúc (không bắt buộc):</label>
                  <input type="time" class="input-field" id="fixed-end" value="${slot.endTime || ''}">
                </div>
              </div>
            </div>
            <div class="modal-footer" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
              <button type="button" class="btn btn-outline" id="btn-delete-fixed-slot" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);">
                Xóa Ca Học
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

    container.querySelectorAll('#fixed-edit-type-seg .tkb-seg-btn').forEach(btn => {
      btn.onclick = () => {
        selectedScheduleType = btn.getAttribute('data-type');
        container.querySelectorAll('#fixed-edit-type-seg .tkb-seg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      };
    });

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
      const dayOfWeek = Number(container.querySelector('#fixed-day').value);
      const session = container.querySelector('#fixed-session').value;
      const khungGio = container.querySelector('#fixed-khung').value.trim();
      const room = container.querySelector('#fixed-room').value.trim();
      let startTime = container.querySelector('#fixed-start').value;
      let endTime = container.querySelector('#fixed-end').value;

      let periodStart = null;
      let periodEnd = null;
      const tietMatch = khungGio.match(/tiết\s*(\d+)(?:\s*[-~–]\s*(\d+))?/i);
      if (tietMatch) {
        periodStart = Math.min(5, Math.max(1, parseInt(tietMatch[1], 10)));
        periodEnd = Math.min(5, Math.max(periodStart, parseInt(tietMatch[2] || tietMatch[1], 10)));
      }

      store.updateScheduleSlot(slot.id, {
        subject,
        dayOfWeek,
        room,
        startTime,
        endTime,
        session,
        khungGio,
        periodStart,
        periodEnd,
        scheduleType: selectedScheduleType
      });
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
            <h3>Quản Lý & Xóa Lịch Học Cố Định</h3>
            <button class="modal-close-btn" id="close-del-fixed-modal">✕</button>
          </div>
          <div class="modal-body" style="overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:0.75rem;">
            ${fixedSlots.length === 0 ? `
              <div style="text-align:center;padding:2rem;color:var(--text-muted);">Không có ca học cố định nào trong danh sách.</div>
            ` : fixedSlots.map(s => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.8rem;background:var(--surface-muted);border-radius:var(--radius-sm);">
                <div>
                  <div style="font-weight:700;font-size:0.85rem;">${s.subject}</div>
                  <div style="font-size:0.75rem;color:var(--text-muted);">Thứ ${s.dayOfWeek === 8 ? 'CN' : s.dayOfWeek} • ${s.startTime} - ${s.endTime} ${s.room ? `• ${s.room}` : ''}</div>
                </div>
                <button class="btn btn-outline btn-sm delete-single-fixed-btn" data-slot-id="${s.id}" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);">
                   Xóa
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

    const tasks = store.getState().data?.tasks || [];
    const linkedTask = tasks.find(t => t.id === slot.linkedTaskId || t.linkedActivityId === slot.id);

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:460px;">
          <div class="modal-header">
            <h3>Cập Nhật Hạn Chót (Deadline)</h3>
            <button class="modal-close-btn" id="close-dl-modal">✕</button>
          </div>
          <form id="dl-edit-form">
            <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Nhiệm vụ / Hoạt động:</label>
                <input type="text" class="input-field" id="dl-subject" value="${slot.subject}" required>
              </div>
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Hạn chót (Deadline):</label>
                  <input type="date" class="input-field" id="dl-date" value="${slot.deadline || new Date().toISOString().split('T')[0]}" required>
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Thời lượng (phút, tùy chọn):</label>
                  <input type="number" class="input-field" id="dl-minutes" value="${linkedTask?.estimatedMinutes || ''}" min="5" max="480" placeholder="Không bắt buộc">
                </div>
              </div>
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.25rem;">
                  <label style="font-size:0.82rem;font-weight:700;">Khung giờ thực hiện (không bắt buộc):</label>
                  <button type="button" id="btn-clear-dl-time" style="background:none;border:none;color:#ef4444;font-size:0.75rem;font-weight:700;cursor:pointer;padding:0;">Xóa giờ</button>
                </div>
                <div style="display:flex;gap:1rem;">
                  <div style="flex:1;">
                    <label style="font-size:0.75rem;color:var(--text-muted);display:block;margin-bottom:2px;">Giờ bắt đầu:</label>
                    <input type="time" class="input-field" id="dl-start" value="${slot.startTime || ''}">
                  </div>
                  <div style="flex:1;">
                    <label style="font-size:0.75rem;color:var(--text-muted);display:block;margin-bottom:2px;">Giờ kết thúc:</label>
                    <input type="time" class="input-field" id="dl-end" value="${slot.endTime || ''}">
                  </div>
                </div>
              </div>
            </div>
            <div class="modal-footer" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
              <button type="button" class="btn btn-outline" id="btn-delete-slot" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);">
                Xóa Khỏi TKB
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

    container.querySelector('#btn-clear-dl-time').onclick = () => {
      container.querySelector('#dl-start').value = '';
      container.querySelector('#dl-end').value = '';
    };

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
      const startTime = container.querySelector('#dl-start').value.trim();
      const endTime = container.querySelector('#dl-end').value.trim();
      const minsVal = container.querySelector('#dl-minutes').value.trim();
      const estimatedMinutes = Number(minsVal) > 0 ? Number(minsVal) : null;

      store.updateScheduleSlot(slot.id, { subject, deadline, startTime, endTime, estimatedMinutes });
      container.innerHTML = '';
      this.showToast("Đã cập nhật nhiệm vụ thành công!", 'success');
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
            <h3>Quản Lý & Xóa Nhiệm Vụ Hoạt Động</h3>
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
                  <div style="font-size:0.75rem;color:var(--text-muted);">Thứ ${s.dayOfWeek === 8 ? 'CN' : s.dayOfWeek} • ${s.startTime} - ${s.endTime} ${s.deadline ? `• Hạn: ${s.deadline}` : ''}</div>
                </div>
                <button class="btn btn-outline btn-sm delete-single-slot-btn" data-slot-id="${s.id}" style="color:var(--color-alert);border-color:rgba(239,68,68,0.4);">
                   Xóa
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

    const totalTaskMinutes = activeTasks.reduce((sum, t) => sum + (Number(t.estimatedMinutes) > 0 ? Number(t.estimatedMinutes) : 0), 0);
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
                  Đồng Hồ Hẹn Giờ Tự Chọn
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
              ${(() => {
        const rem = store.getRemainingTimerSeconds();
        const m = Math.floor(rem / 60);
        const s = rem % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      })()}
            </div>

            <!-- Timer Action Buttons -->
            <div style="display:flex;justify-content:center;gap:1rem;">
              <button class="btn btn-primary btn-lg" id="btn-toggle-study-timer">
                ${store.globalTimer.running ? 'Tạm Dừng' : (store.globalTimer.remainingSeconds < store.globalTimer.durationMinutes * 60 ? 'Tiếp Tục' : 'Bắt Đầu Học')}
              </button>
              <button class="btn btn-secondary btn-lg" id="btn-reset-study-timer">
                 Đặt Lại
              </button>
            </div>
          </div>

          <!-- 2. PHẦN PHÂN TÍCH MỨC ĐỘ KHẢ THI CÁC HOẠT ĐỘNG (NHẮC NGHỈ SAU 60P) -->
          <div class="card" style="border-left:5px solid ${isOverload ? '#ef4444' : '#10b981'};">
            <div class="card-header">
              <div>
                <h3 style="display:flex;align-items:center;gap:0.4rem;">
                  Phân Tích Mức Độ Khả Thi
                </h3>
                <p>AI tự động phân tích thời gian các nhiệm vụ tối nay so với thời gian đến giờ ngủ</p>
              </div>
              <span class="badge ${isOverload ? 'badge-alert' : 'badge-success'}">
                ${isOverload ? 'Cảnh báo quá tải ' : 'Kế hoạch hợp lý '}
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
                  Lời khuyên từ Trợ lý AI:
                </div>
                ${isOverload ? `
                  <p style="color:#b91c1c;">
                     Tổng thời gian các nhiệm vụ (${totalTaskMinutes} phút) vượt quá thời gian đến giờ đi ngủ (${availableMinutes} phút). Bạn nên ưu tiên hoàn thành các bài tập gấp nhất trước và dời các bài chưa gấp sang hôm sau để đảm bảo giấc ngủ.
                  </p>
                ` : `
                  <p style="color:#047857;">
                     Kế hoạch tối nay rất vừa vặn và khả thi (${loadPercent}% tải). Bạn hoàn toàn có thể hoàn thành đúng tiến độ trước khi đến giờ đi ngủ!
                  </p>
                `}
                <div style="background:#e0f2fe;color:#0369a1;padding:0.6rem 0.8rem;border-radius:var(--radius-sm);margin-top:0.3rem;">
                   <strong>Nhắc nhở sức khỏe:</strong>Hãy chủ động thư giãn 5 - 10 phút sau mỗi <strong>60 phút học tập</strong>để bảo vệ mắt và giữ cho não bộ luôn tỉnh táo!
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
        store.setTimerDuration(mins);
        if (displayEl) displayEl.textContent = `${String(mins).padStart(2, '0')}:00`;
        if (toggleBtn) toggleBtn.textContent = 'Bắt Đầu Học';
        this.showToast(`Đã chọn: ${mins} phút`, 'info');
      };
    });

    const customInput = container.querySelector('#custom-timer-input');
    const applyCustomBtn = container.querySelector('#btn-apply-custom-timer');
    if (applyCustomBtn && customInput) {
      applyCustomBtn.onclick = () => {
        const val = Number(customInput.value) || 25;
        store.setTimerDuration(val);
        if (displayEl) displayEl.textContent = `${String(val).padStart(2, '0')}:00`;
        if (toggleBtn) toggleBtn.textContent = 'Bắt Đầu Học';
        this.showToast(`Đã thiết lập đồng hồ: ${val} phút`, 'info');
      };
    }

    if (toggleBtn) {
      toggleBtn.onclick = () => {
        if (store.globalTimer.running) {
          store.pauseTimer();
          toggleBtn.textContent = 'Tiếp Tục';
        } else {
          store.resumeTimer();
          toggleBtn.textContent = ' Tạm Dừng';
        }
      };
    }

    if (resetBtn) {
      resetBtn.onclick = () => {
        store.resetTimer();
        stopTimerAlarmChime();
        if (displayEl) displayEl.textContent = `${String(store.globalTimer.durationMinutes).padStart(2, '0')}:00`;
        if (toggleBtn) toggleBtn.textContent = 'Bắt Đầu Học';
        this.showToast("Đã đặt lại đồng hồ.", 'info');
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
            <h3>Danh Sách Deadlines Cần Làm (${activeTasks.length})</h3>
            <p>Đánh dấu vào ô hoàn thành để đưa nhiệm vụ qua danh sách đã làm và tự động xóa khỏi thời khóa biểu</p>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-add-task-from-deadlines">+ Thêm Bài Tập Mới</button>
        </div>

        ${activeTasks.length === 0 ? `
          <div style="text-align:center;padding:3rem 1rem;color:var(--text-muted);">
            <div style="font-size:3rem;margin-bottom:0.5rem;"></div>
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
                        <span>${t.subject}</span>
                        ${Number(t.estimatedMinutes) > 0 ? `<span>${Number(t.estimatedMinutes)} phút</span>` : '<span style="color:var(--text-muted);">Chưa đặt thời lượng</span>'}
                        <span>Hạn chót: <strong>${t.deadline}</strong></span>
                      </div>
                    </div>
                  </div>

                  <button class="btn btn-outline btn-sm delete-task-btn" data-task-id="${t.id}" style="color:var(--color-alert);border-color:rgba(239,68,68,0.3);">
                     Xóa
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
        this.showToast(" Đã hoàn thành nhiệm vụ và tự động xóa khỏi thời khóa biểu Tổng Quát!", 'success');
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
            <h3>Các Nhiệm Vụ Đã Hoàn Thành (${completedTasks.length})</h3>
            <p>Hệ thống tự động lưu trữ và sẽ tự động xóa các nhiệm vụ đã hoàn thành sau 1 ngày</p>
          </div>
        </div>

        ${completedTasks.length === 0 ? `
          <div style="text-align:center;padding:3rem 1rem;color:var(--text-muted);">
            <div style="font-size:2.5rem;margin-bottom:0.5rem;"></div>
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
                  <span class="badge badge-success">Đã hoàn thành </span>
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
    const totalStudyMins = tasks.reduce((sum, t) => sum + (Number(t.estimatedMinutes) > 0 ? Number(t.estimatedMinutes) : 0), 0);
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

        <!-- 0. BÁO CÁO SỨC KHỎE & GIỜ NGỦ (DI CHUYỂN TỪ TỔNG QUÁT SANG ĐẦU TRANG SỨC KHỎE) -->
        <div class="card" id="health-sleep-report-card" style="border:1.5px solid ${!isSleepShort ? '#a7f3d0' : '#fecaca'};">
          <div class="card-header">
            <div>
              <h3 style="color:${!isSleepShort ? '#047857' : '#b91c1c'};">
                Báo Cáo Sức Khỏe & Giờ Ngủ
              </h3>
              <p>Thiết lập giờ đi ngủ và giờ thức dậy để hệ thống phân tích thể trạng và bảo vệ giấc ngủ</p>
            </div>
            <span class="badge ${!isSleepShort ? 'badge-success' : 'badge-alert'}">
              ${!isSleepShort ? 'Đạt chuẩn sức khỏe' : 'Cảnh báo thiếu ngủ'}
            </span>
          </div>

          <div style="display:flex;flex-direction:column;gap:0.9rem;margin-top:0.5rem;">
            <div class="grid-2" style="gap:1rem;">
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.3rem;">Giờ đi ngủ tối nay:</label>
                <input type="time" class="input-field" id="report-sleep-start" value="${sleepStart}">
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.3rem;">Thời gian sáng mai bạn thức dậy:</label>
                <input type="time" class="input-field" id="report-wake-time" value="${wakeEnd}">
              </div>
            </div>

            <div>
              <button class="btn btn-primary btn-sm" id="btn-recalculate-sleep">
                Cập Nhật & Phân Tích Giờ Ngủ
              </button>
            </div>
          </div>
        </div>

        <!-- 1. PHẦN NHẮC NHỞ ĐI NGỦ (CÓ ĐỒNG HỒ NHỎ ĐẾM NGƯỢC THỜI GIAN THỰC & CHUÔNG BÁO) -->
        <div class="card" id="bedtime-reminder-card" style="border:2px solid var(--border-light);transition:all 0.3s ease;">
          <div class="card-header" style="flex-wrap:wrap;gap:0.75rem;">
            <div>
              <h3 style="display:flex;align-items:center;gap:0.4rem;color:var(--text-main);">
                Nhắc Nhở Giờ Đi Ngủ
              </h3>
              <p>Mục tiêu giờ ngủ bạn tự thiết lập: <strong>${sleepStart}</strong></p>
            </div>
            <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" id="btn-test-bedtime-chime" style="min-height:38px;color:#047857;border-color:#6ee7b7;">
                 Thử Chuông Báo Ngủ
              </button>
              <button class="btn btn-outline btn-sm" id="btn-change-bedtime" style="min-height:38px;">Đổi Giờ Ngủ</button>
            </div>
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

            <div style="max-width:380px;font-size:0.82rem;color:var(--text-secondary);background:var(--surface-muted);padding:0.85rem 1rem;border-radius:var(--radius-sm);line-height:1.5;">
               Khi đồng hồ đếm về 0, hệ thống sẽ <strong>phát chuông nhạc ru ngủ và mở màn hình nhắc nhở</strong>giúp bạn dừng học và lên giường đi ngủ đúng giờ!
            </div>
          </div>
        </div>

        <!-- 2. PHẦN ĐÁNH GIÁ SỨC KHỎE VÀ GIỜ NGỦ -->
        <div class="card" style="border-left:5px solid ${isHealthy ? '#10b981' : '#ef4444'};">
          <div class="card-header">
            <div>
              <h3 style="display:flex;align-items:center;gap:0.4rem;">
                Đánh Giá Sức Khỏe & Giờ Ngủ
              </h3>
              <p>AI phân tích toàn bộ thời gian bạn thực hiện nhiệm vụ và thời gian ngủ để đánh giá mức độ phù hợp</p>
            </div>
            <span class="badge ${isHealthy ? 'badge-success' : 'badge-alert'}">
              ${isHealthy ? 'Lịch học lành mạnh ' : 'Cần điều chỉnh '}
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
              <div style="color:#b91c1c;font-weight:700;margin-bottom:0.25rem;">Cảnh báo sức khỏe từ AI:</div>
              <ul style="margin:0 0 0 1.25rem;padding:0;color:#991b1b;">
                ${isSleepShort ? `<li>Thời gian ngủ dự kiến chỉ có <strong>${sleepDuration} tiếng</strong>(chưa đạt mức tối thiểu 7.0 tiếng). Bạn cần dời giờ ngủ sớm hơn để hồi phục não bộ.</li>` : ''}
                ${isOverworked ? `<li>Khối lượng bài tập (${totalStudyMins} phút) đang ở mức quá tải. Học dồn dập trên 4 tiếng sẽ làm giảm sút khả năng ghi nhớ dài hạn.</li>` : ''}
              </ul>
            ` : `
              <div style="color:#047857;">
                 <strong>Lịch học của bạn rất phù hợp:</strong>Sự phân bổ giữa thời gian làm nhiệm vụ (${studyHours}h) và giấc ngủ (${sleepDuration}h) hoàn toàn hợp lý, giúp bạn duy trì năng lượng dồi dào và tiếp thu kiến thức tốt nhất!
              </div>
            `}
          </div>
        </div>

      </div>
    `;

    const testChimeBtn = container.querySelector('#btn-test-bedtime-chime');
    if (testChimeBtn) {
      testChimeBtn.onclick = () => {
        if (!this.bedtimeAlarmRinging) {
          playBedtimeAlarmChime();
          this.bedtimeAlarmRinging = true;
          testChimeBtn.textContent = ' Dừng Chuông Thử';
          testChimeBtn.style.color = '#dc2626';
          testChimeBtn.style.borderColor = '#fca5a5';
          this.showToast('Đang phát chuông nhạc nhắc ngủ nhẹ nhàng...', 'info');
        } else {
          stopBedtimeAlarmChime();
          this.bedtimeAlarmRinging = false;
          testChimeBtn.textContent = ' Thử Chuông Báo Ngủ';
          testChimeBtn.style.color = '#047857';
          testChimeBtn.style.borderColor = '#6ee7b7';
          this.showToast('Đã dừng chuông báo ngủ.', 'info');
        }
      };
    }

    const btnRecalcSleep = container.querySelector('#btn-recalculate-sleep');
    if (btnRecalcSleep) {
      btnRecalcSleep.onclick = () => {
        const sleepTime = container.querySelector('#report-sleep-start').value;
        const wakeTime = container.querySelector('#report-wake-time').value;
        store.saveCheckIn({
          ...checkIn,
          sleepTime,
          wakeTime
        });
        store.saveSettings({ sleepStart: sleepTime, sleepEnd: wakeTime });
        this.showToast("Đã cập nhật giờ ngủ & giờ dậy!", 'success');
        this.render();
      };
    }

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

    const goodTasks = [];
    const fairTasks = [];
    const poorTasks = [];

    otherActivities.forEach(slot => {
      const linkedTask = tasks.find(t => t.id === slot.linkedTaskId || t.title === slot.subject);
      const evalStatus = linkedTask?.completionEvaluation || slot.completionEvaluation || 'Chưa nhận xét';
      if (evalStatus === 'Tốt') goodTasks.push(slot);
      else if (evalStatus === 'Khá') fairTasks.push(slot);
      else if (evalStatus === 'Chưa Tốt') poorTasks.push(slot);
    });

    const goodCount = goodTasks.length;
    const fairCount = fairTasks.length;
    const poorCount = poorTasks.length;

    const avgSleepHours = data.todayCheckIn?.sleepHours || 7.0;

    // AI Evaluation trigger: totalTasks > 0 && evaluatedTasks === totalTasks
    const totalOtherTasks = otherActivities.length;
    const evaluatedOtherTasks = goodCount + fairCount + poorCount;
    const goodPct = totalOtherTasks > 0 ? Math.round((goodCount / totalOtherTasks) * 100) : 0;
    const fairPct = totalOtherTasks > 0 ? Math.round((fairCount / totalOtherTasks) * 100) : 0;
    const poorPct = totalOtherTasks > 0 ? Math.round((poorCount / totalOtherTasks) * 100) : 0;

    const isAiTriggered = totalOtherTasks > 0 && evaluatedOtherTasks === totalOtherTasks;

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:1.75rem;">
        
        <!-- 1. BẢNG THỜI KHÓA BIỂU CÁC HOẠT ĐỘNG KHÁC (LƯU DỮ LIỆU TUẦN) -->
        <div class="card">
          <div class="card-header" style="flex-wrap:wrap;gap:0.75rem;">
            <div>
              <h3>Thời Khóa Biểu: Các Hoạt Động Khác (Tuần Hoạt Động)</h3>
              <p>Dữ liệu nhiệm vụ được lưu giữ trong tuần. Bấm vào từng ô để nhận xét mức độ hoàn thành: Tốt, Khá, Chưa Tốt.</p>
            </div>
            <div style="font-size:0.82rem;font-weight:700;color:var(--primary-600);background:#ecfdf5;padding:0.35rem 0.75rem;border-radius:9999px;">
              Tiến độ nhận xét: ${evaluatedOtherTasks}/${totalOtherTasks}
            </div>
          </div>

          <!-- Weekly grid with mobile scroll wrapper -->
          <div class="timetable-scroll-wrapper">
            <div class="weekly-timetable-grid" style="display:grid;grid-template-columns:repeat(7, 1fr);gap:0.75rem;min-width:680px;margin-top:0.5rem;">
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

        const timeLabel = this._formatActivityTimeLabel(slot);
        return `
                          <div class="slot-card report-rate-slot" 
                               data-slot-id="${slot.id}" data-task-id="${slot.linkedTaskId || ''}" data-subject="${slot.subject}"
                               title="Bấm để nhận xét mức độ hoàn thành"
                               style="cursor:pointer;padding:0.6rem;border-radius:var(--radius-sm);background:#ffffff;border:1px solid var(--border-light);transition:transform 0.2s;">
                            ${timeLabel ? `<div style="font-size:0.72rem;color:var(--text-muted);">${timeLabel}</div>` : ''}
                            <div style="font-size:0.82rem;font-weight:800;color:var(--text-main);margin:2px 0;">${slot.subject}</div>
                            <div style="margin-top:4px;">
                              <span class="badge ${badgeClass}" style="font-size:0.68rem;">${evalStatus}</span>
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
        </div>

        <!-- 2. KHUNG AI PHÂN TÍCH TUẦN QUA THEO 3 Ý -->
        ${isAiTriggered ? `
          <div class="card" style="border:1.5px solid #10b981;box-shadow:0 8px 24px rgba(16,185,129,0.12);">
            <div class="card-header">
              <div>
                <h3 style="display:flex;align-items:center;gap:0.4rem;color:#047857;">
                  Khung AI Phân Tích Học Tập & Sức Khỏe Tuần Qua
                </h3>
                <p>Tổng kết mức độ hiệu quả, phát hiện bài chưa hiệu quả và đánh giá sức khỏe</p>
              </div>
              <span class="badge badge-success">AI Report Kích Hoạt Tức Thì</span>
            </div>

            <div style="display:flex;flex-direction:column;gap:1.25rem;margin-top:0.75rem;">
              
              <!-- Ý 1: THỐNG KÊ MỨC ĐỘ HIỆU QUẢ VỚI 3 CẤP ĐỘ CỤ THỂ VÀ DANH SÁCH -->
              <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-md);">
                <div style="font-weight:800;font-size:0.92rem;color:var(--text-main);margin-bottom:0.6rem;display:flex;align-items:center;gap:0.4rem;">
                  1. Mức độ hiệu quả của các nhiệm vụ bạn đã làm:
                </div>
                <div style="font-size:0.85rem;color:var(--text-secondary);line-height:1.6;margin-bottom:0.75rem;">
                  Trong tuần vừa qua, bạn đã hoàn thành và tự nhận xét toàn bộ <strong>${totalOtherTasks} nhiệm vụ</strong>. Hệ thống phân loại chi tiết theo 3 mức độ:
                </div>

                <div style="display:flex;flex-direction:column;gap:0.65rem;">
                  <!-- Cấp độ 1: Tốt -->
                  <div style="background:#ffffff;border:1px solid #bbf7d0;border-left:4px solid #10b981;border-radius:var(--radius-sm);padding:0.65rem 0.85rem;">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.35rem;">
                      <span style="font-weight:700;color:#047857;font-size:0.85rem;">Hiệu quả cao (Đạt Tốt):</span>
                      <strong style="color:#047857;font-size:0.85rem;">${goodCount}/${totalOtherTasks} nhiệm vụ (${goodPct}%)</strong>
                    </div>
                    ${goodTasks.length > 0 ? `
                      <div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:0.4rem;">
                        ${goodTasks.map(t => `<span class="badge badge-success" style="font-size:0.75rem;">${t.subject} (Thứ ${t.dayOfWeek})</span>`).join('')}
                      </div>
                    ` : '<div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.3rem;">Chưa có nhiệm vụ đạt mức này</div>'}
                  </div>

                  <!-- Cấp độ 2: Khá -->
                  <div style="background:#ffffff;border:1px solid #fde68a;border-left:4px solid #f59e0b;border-radius:var(--radius-sm);padding:0.65rem 0.85rem;">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.35rem;">
                      <span style="font-weight:700;color:#b45309;font-size:0.85rem;">Trung bình (Đạt Khá / Cần cải thiện):</span>
                      <strong style="color:#b45309;font-size:0.85rem;">${fairCount}/${totalOtherTasks} nhiệm vụ (${fairPct}%)</strong>
                    </div>
                    ${fairTasks.length > 0 ? `
                      <div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:0.4rem;">
                        ${fairTasks.map(t => `<span class="badge badge-warning" style="font-size:0.75rem;">${t.subject} (Thứ ${t.dayOfWeek})</span>`).join('')}
                      </div>
                    ` : '<div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.3rem;">Không có nhiệm vụ ở mức này</div>'}
                  </div>

                  <!-- Cấp độ 3: Chưa tốt -->
                  <div style="background:#ffffff;border:1px solid #fecaca;border-left:4px solid #ef4444;border-radius:var(--radius-sm);padding:0.65rem 0.85rem;">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.35rem;">
                      <span style="font-weight:700;color:#b91c1c;font-size:0.85rem;">Chưa hiệu quả (Chưa Tốt):</span>
                      <strong style="color:#b91c1c;font-size:0.85rem;">${poorCount}/${totalOtherTasks} nhiệm vụ (${poorPct}%)</strong>
                    </div>
                    ${poorTasks.length > 0 ? `
                      <div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:0.4rem;">
                        ${poorTasks.map(t => `<span class="badge badge-alert" style="font-size:0.75rem;">${t.subject} (Thứ ${t.dayOfWeek})</span>`).join('')}
                      </div>
                    ` : '<div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.3rem;">Không có nhiệm vụ nào chưa tốt!</div>'}
                  </div>
                </div>
              </div>

              <!-- Ý 2: PHƯƠNG ÁN KHẮC PHỤC GẮN CHẶT VỚI ĐÚNG MÔN HỌC / NHIỆM VỤ THỰC TẾ -->
              <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-md);">
                <div style="font-weight:800;font-size:0.92rem;color:var(--text-main);margin-bottom:0.4rem;display:flex;align-items:center;gap:0.4rem;">
                  2. Nhiệm vụ chưa hiệu quả và phương án khắc phục:
                </div>
                ${poorTasks.length > 0 ? `
                  <div style="font-size:0.85rem;color:var(--text-secondary);line-height:1.5;margin-bottom:0.65rem;">
                    Hệ thống ghi nhận có <strong>${poorTasks.length} nhiệm vụ</strong>được đánh giá Chưa Hiệu Quả. Dưới đây là phương án khắc phục chuyên biệt gắn với đúng môn học của bạn:
                  </div>
                  <div style="display:flex;flex-direction:column;gap:0.6rem;">
                    ${poorTasks.map(task => {
      const advice = getTaskSpecificAdvice(task.subject);
      return `
                        <div style="background:#ffffff;border:1px solid #fecaca;border-left:4px solid #ef4444;border-radius:var(--radius-sm);padding:0.75rem 1rem;">
                          <div style="font-weight:700;color:#b91c1c;display:flex;align-items:center;gap:0.4rem;font-size:0.88rem;">
                            <span>${advice.icon}</span>${task.subject} — Phân loại: ${advice.domain} (Thứ ${task.dayOfWeek})
                          </div>
                          <div style="font-size:0.83rem;color:var(--text-secondary);margin-top:0.35rem;line-height:1.5;">
                             <strong>Phương án khắc phục cụ thể:</strong>${advice.solution}
                          </div>
                        </div>
                      `;
    }).join('')}
                  </div>
                ` : fairTasks.length > 0 ? `
                  <div style="font-size:0.85rem;color:var(--text-secondary);line-height:1.5;margin-bottom:0.65rem;">
                     Toàn bộ nhiệm vụ đều không có bài nào "Chưa Tốt". Tuy nhiên, có <strong>${fairTasks.length} nhiệm vụ Đạt Khá</strong>có thể cải thiện lên mức Tốt nếu áp dụng phương pháp sau:
                  </div>
                  <div style="display:flex;flex-direction:column;gap:0.6rem;">
                    ${fairTasks.map(task => {
      const advice = getTaskSpecificAdvice(task.subject);
      return `
                        <div style="background:#ffffff;border:1px solid #fde68a;border-left:4px solid #f59e0b;border-radius:var(--radius-sm);padding:0.75rem 1rem;">
                          <div style="font-weight:700;color:#b45309;display:flex;align-items:center;gap:0.4rem;font-size:0.88rem;">
                            <span>${advice.icon}</span>${task.subject} — Phân loại: ${advice.domain} (Thứ ${task.dayOfWeek})
                          </div>
                          <div style="font-size:0.83rem;color:var(--text-secondary);margin-top:0.35rem;line-height:1.5;">
                             <strong>Gợi ý nâng cao hiệu suất:</strong>${advice.solution}
                          </div>
                        </div>
                      `;
    }).join('')}
                  </div>
                ` : `
                  <div style="font-size:0.85rem;color:#047857;line-height:1.5;background:#f0fdf4;padding:0.75rem 1rem;border-radius:var(--radius-sm);border:1px solid #bbf7d0;">
                     <strong>Rất tuyệt vời!</strong>Toàn bộ 100% nhiệm vụ trong tuần của bạn đều đạt mức Đạt Tốt. Tinh thần kỷ luật và phương pháp học tập của bạn đang đạt hiệu suất rất cao, hãy tiếp tục duy trì nhé!
                  </div>
                `}
              </div>

              <!-- Ý 3: ĐÁNH GIÁ SỨC KHỎE VÀ GIẤC NGỦ -->
              <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-md);">
                <div style="font-weight:800;font-size:0.92rem;color:var(--text-main);margin-bottom:0.35rem;display:flex;align-items:center;gap:0.4rem;">
                  3. Tình trạng sức khỏe và thời lượng giấc ngủ:
                </div>
                <div style="font-size:0.85rem;color:var(--text-secondary);line-height:1.5;">
                  Tuần vừa rồi trung bình mỗi ngày bạn ngủ được <strong>${avgSleepHours} tiếng</strong>.
                  ${avgSleepHours >= 7.0 ? `
                    <span style="color:#047857;"><strong>Đã đảm bảo sức khỏe:</strong>Giấc ngủ trên 7 tiếng giúp não bộ phục hồi tế bào thần kinh, đảm bảo sự tập trung cao độ và sẵn sàng cho các bài kiểm tra sắp tới.</span>
                  ` : `
                    <span style="color:#dc2626;"><strong>Chưa đảm bảo sức khỏe:</strong>Ngủ dưới 7 tiếng làm giảm đáng kể khả năng ghi nhớ và tăng stress. Hãy thu xếp kết thúc bài tập trước 22:30 để ngủ đủ giấc hơn trong tuần tới.</span>
                  `}
                </div>
              </div>

            </div>
          </div>
        ` : `
          <div class="card" style="border:1.5px dashed #10b981;background:#f0fdf4;padding:1.75rem;text-align:center;">
            <div style="font-size:2.5rem;margin-bottom:0.5rem;"></div>
            <h3 style="color:#047857;margin-bottom:0.5rem;">Khung AI Đánh Giá Đang Chờ Nhận Xét</h3>
            <p style="color:var(--text-secondary);font-size:0.9rem;max-width:540px;margin:0 auto 0.75rem;line-height:1.5;">
              ${totalOtherTasks === 0
        ? 'Tuần này bạn chưa có nhiệm vụ nào trong Thời khóa biểu các hoạt động khác. Hãy thêm nhiệm vụ và nhận xét để AI kích hoạt báo cáo!'
        : `Tiến độ nhận xét: Bạn đã nhận xét <strong>${evaluatedOtherTasks}/${totalOtherTasks} nhiệm vụ</strong>. Ngay khi bạn bấm nhận xét hoàn tất cả ${totalOtherTasks} nhiệm vụ hiện có, AI sẽ tự động phân tích và xuất báo cáo ngay lập tức mà không cần đợi đến cuối tuần!`
      }
            </p>
            <div style="font-size:0.82rem;color:#059669;font-weight:700;">
               Bấm vào từng ô nhiệm vụ ở bảng trên để chấm điểm: Tốt, Khá, hoặc Chưa Tốt.
            </div>
          </div>
        `}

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
            <h3>Nhận Xét Mức Độ Hoàn Thành</h3>
            <button class="modal-close-btn" id="close-eval-modal">✕</button>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
            <p style="font-size:0.88rem;color:var(--text-main);">
              Chọn mức độ hoàn thành cho nhiệm vụ: <strong>${subject}</strong>
            </p>
            <div style="display:flex;flex-direction:column;gap:0.6rem;">
              <button class="btn btn-outline eval-choice-btn" data-val="Tốt" style="justify-content:flex-start;padding:0.85rem;border-color:#10b981;color:#047857;">
                 <strong>Tốt</strong>- Hoàn thành đúng giờ, hiểu bài sâu
              </button>
              <button class="btn btn-outline eval-choice-btn" data-val="Khá" style="justify-content:flex-start;padding:0.85rem;border-color:#f59e0b;color:#d97706;">
                 <strong>Khá</strong>- Hoàn thành cơ bản, còn vài chỗ vướng
              </button>
              <button class="btn btn-outline eval-choice-btn" data-val="Chưa Tốt" style="justify-content:flex-start;padding:0.85rem;border-color:#ef4444;color:#dc2626;">
                 <strong>Chưa Tốt / Chưa hiệu quả</strong>- Mất tập trung, chưa đạt mục tiêu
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
  // =========================================================================
  // VIEW 5: CÀI ĐẶT & QUYỀN RIÊNG TƯ (REDESIGNED TABBED LAYOUT)
  // =========================================================================
  renderSettings(container, state) {
    const { currentUser, data } = state;
    const isAdmin = currentUser.role === 'admin' || (currentUser.email && currentUser.email.toLowerCase() === 'bichdinhnguyen176@gmail.com');
    const supabaseConnected = !!getSupabase();
    const currentTab = this.activeSettingsTab || 'profile';

    container.innerHTML = `
      <div class="settings-container">
        
        <!-- SIDEBAR TABS -->
        <div class="settings-sidebar card">
          <div class="settings-sidebar-title" style="font-size:0.75rem;font-weight:800;color:var(--text-muted);text-transform:uppercase;margin:0.25rem 0.5rem 0.5rem;letter-spacing:0.05em;">
            Cài Đặt Hệ Thống
          </div>

          <div class="settings-tabs-scroll">
            <button class="settings-tab-btn ${currentTab === 'profile' ? 'active' : ''}" data-tab="profile">
              Hồ Sơ Cá Nhân
            </button>
            
            <button class="settings-tab-btn ${currentTab === 'ui' ? 'active' : ''}" data-tab="ui">
              Giao Diện & Trải Nghiệm
            </button>
            
            <button class="settings-tab-btn ${currentTab === 'notifications' ? 'active' : ''}" data-tab="notifications">
              Thông Báo Qua Gmail
            </button>
            
            <button class="settings-tab-btn ${currentTab === 'privacy' ? 'active' : ''}" data-tab="privacy">
              Quyền Riêng Tư & Dữ Liệu
            </button>

            ${isAdmin ? `
              <button class="settings-tab-btn ${currentTab === 'admin' ? 'active' : ''}" data-tab="admin" style="color:#7c3aed;">
                Quản Trị Viên (Admin)
              </button>
            ` : ''}
          </div>

          <div class="settings-logout-wrap" style="margin-top:auto;padding-top:1rem;border-top:1px solid var(--border-light);">
            <button class="btn btn-outline btn-sm" id="btn-user-logout" style="width:100%;color:var(--color-alert);border-color:rgba(239,68,68,0.3);">
              Đăng Xuất
            </button>
          </div>
        </div>

        <!-- MAIN CONTENT PANEL -->
        <div class="settings-content">
          
          <!-- TAB 1: HỒ SƠ CÁ NHÂN -->
          ${currentTab === 'profile' ? `
            <div class="card" style="display:flex;flex-direction:column;gap:1.5rem;">
              <div class="card-header">
                <div>
                  <h3>Hồ Sơ Học Sinh</h3>
                  <p>Quản lý thông tin tài khoản và mục tiêu học tập</p>
                </div>
              </div>

              <!-- Avatar Section with preview and change -->
              <div style="display:flex;align-items:center;gap:1.25rem;padding:1rem;background:var(--surface-muted);border-radius:var(--radius-md);">
                <div id="settings-avatar-preview" style="width:72px;height:72px;border-radius:50%;background:linear-gradient(135deg,#10b981,#0284c7);color:#fff;display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:800;overflow:hidden;border:2px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
                  ${currentUser.avatarUrl ? `<img src="${currentUser.avatarUrl}" style="width:100%;height:100%;object-fit:cover;">` : (currentUser.name ? currentUser.name.charAt(0).toUpperCase() : '')}
                </div>
                <div>
                  <div style="font-weight:800;font-size:1rem;color:var(--text-main);">${currentUser.name}</div>
                  <div style="font-size:0.8rem;color:var(--text-muted);margin:2px 0 0.5rem;">${currentUser.email}</div>
                  <input type="file" id="settings-avatar-input" accept="image/*" style="display:none;">
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-choose-avatar">
                     Thay đổi ảnh đại diện
                  </button>
                </div>
              </div>

              <form id="settings-profile-form" style="display:flex;flex-direction:column;gap:1rem;">
                <div class="grid-2">
                  <div>
                    <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Họ và tên học sinh:</label>
                    <input type="text" class="input-field" id="settings-name" value="${currentUser.name || ''}" required>
                  </div>
                  <div>
                    <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Khối lớp:</label>
                    <select class="input-field" id="settings-grade">
                      <option value="Lớp 10" ${currentUser.grade === 'Lớp 10' ? 'selected' : ''}>Lớp 10</option>
                      <option value="Lớp 11" ${currentUser.grade === 'Lớp 11' ? 'selected' : ''}>Lớp 11</option>
                      <option value="Lớp 12" ${currentUser.grade === 'Lớp 12' ? 'selected' : ''}>Lớp 12</option>
                      <option value="Khác" ${currentUser.grade === 'Khác' ? 'selected' : ''}>Khác</option>
                    </select>
                  </div>
                </div>

                <div class="grid-2">
                  <div>
                    <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Trường học / Mục tiêu học tập:</label>
                    <input type="text" class="input-field" id="settings-school" value="${currentUser.school || currentUser.targetExam || 'Tốt nghiệp THPT'}" placeholder="Trường THPT hoặc mục tiêu thi cử">
                  </div>
                  <div>
                    <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Email đăng nhập:</label>
                    <input type="email" class="input-field" id="settings-email" value="${currentUser.email || ''}" readonly style="background:var(--surface-muted);cursor:not-allowed;">
                  </div>
                </div>

                <div style="border-top:1px solid var(--border-light);padding-top:1rem;margin-top:0.5rem;">
                  <div style="font-weight:700;font-size:0.9rem;margin-bottom:0.75rem;color:var(--text-main);">Đổi Mật Khẩu</div>
                  <div class="grid-2">
                    <div>
                      <label style="font-size:0.8rem;color:var(--text-muted);display:block;margin-bottom:0.25rem;">Mật khẩu mới (tối thiểu 8 ký tự):</label>
                      <input type="password" class="input-field" id="settings-new-pwd" placeholder="Để trống nếu không muốn đổi" minlength="8">
                    </div>
                    <div>
                      <label style="font-size:0.8rem;color:var(--text-muted);display:block;margin-bottom:0.25rem;">Xác nhận mật khẩu mới:</label>
                      <input type="password" class="input-field" id="settings-confirm-pwd" placeholder="Nhập lại mật khẩu mới">
                    </div>
                  </div>
                </div>

                <div style="display:flex;justify-content:flex-end;margin-top:0.5rem;">
                  <button type="submit" class="btn btn-primary">Lưu Thay Đổi Hồ Sơ</button>
                </div>
              </form>
            </div>
          ` : ''}

          <!-- TAB 2: GIAO DIỆN & TRẢI NGHIỆM -->
          ${currentTab === 'ui' ? `
            <div style="display:flex;flex-direction:column;gap:1.5rem;">
              <div class="card">
                <div class="card-header">
                  <div>
                    <h3>Chế Độ Hiển Thị Sáng / Tối</h3>
                    <p>Lựa chọn giao diện dịu mắt cho ban ngày hoặc ban đêm</p>
                  </div>
                </div>
                <div class="grid-2">
                  <div class="theme-select-card" data-theme="light" style="padding:1.25rem;border:2px solid ${data.theme === 'light' ? 'var(--primary-500)' : 'var(--border-light)'};border-radius:var(--radius-md);cursor:pointer;background:#f0fdf4;">
                    <div style="font-weight:800;color:#0f172a;">Giao diện Sáng (Khuyến nghị)</div>
                    <p style="font-size:0.8rem;color:#475569;margin-top:4px;">Nền xanh lơ nhạt êm mắt kết hợp điểm nhấn sinh thái.</p>
                  </div>
                  <div class="theme-select-card" data-theme="dark" style="padding:1.25rem;border:2px solid ${data.theme === 'dark' ? 'var(--primary-500)' : 'var(--border-light)'};border-radius:var(--radius-md);cursor:pointer;background:#0d171e;">
                    <div style="font-weight:800;color:#f1f5f9;">Giao diện Tối (Dark Mode)</div>
                    <p style="font-size:0.8rem;color:#94a3b8;margin-top:4px;">Giảm chói và căng thẳng thị giác khi học đêm.</p>
                  </div>
                </div>
              </div>

              <!-- Color Palette -->
              <div class="card">
                <div class="card-header">
                  <div>
                    <h3>Tông Màu Chủ Đạo (Theme Color)</h3>
                    <p>Cá nhân hóa màu sắc thương hiệu của trang web</p>
                  </div>
                </div>
                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:0.75rem;">
                  <button class="btn theme-color-card" data-color="#10b981" style="background:#ecfdf5;border:2px solid ${data.themeColor === '#10b981' ? '#10b981' : 'transparent'};padding:0.85rem;border-radius:var(--radius-sm);display:flex;flex-direction:column;align-items:center;gap:0.4rem;">
                    <div style="width:24px;height:24px;border-radius:50%;background:#10b981;"></div>
                    <span style="font-size:0.82rem;font-weight:700;color:#065f46;">Xanh Lá Eco</span>
                  </button>
                  <button class="btn theme-color-card" data-color="#0284c7" style="background:#f0f9ff;border:2px solid ${data.themeColor === '#0284c7' ? '#0284c7' : 'transparent'};padding:0.85rem;border-radius:var(--radius-sm);display:flex;flex-direction:column;align-items:center;gap:0.4rem;">
                    <div style="width:24px;height:24px;border-radius:50%;background:#0284c7;"></div>
                    <span style="font-size:0.82rem;font-weight:700;color:#0369a1;">Xanh Ocean</span>
                  </button>
                  <button class="btn theme-color-card" data-color="#8b5cf6" style="background:#f5f3ff;border:2px solid ${data.themeColor === '#8b5cf6' ? '#8b5cf6' : 'transparent'};padding:0.85rem;border-radius:var(--radius-sm);display:flex;flex-direction:column;align-items:center;gap:0.4rem;">
                    <div style="width:24px;height:24px;border-radius:50%;background:#8b5cf6;"></div>
                    <span style="font-size:0.82rem;font-weight:700;color:#6d28d9;">Tím Lavender</span>
                  </button>
                  <button class="btn theme-color-card" data-color="#f97316" style="background:#fff7ed;border:2px solid ${data.themeColor === '#f97316' ? '#f97316' : 'transparent'};padding:0.85rem;border-radius:var(--radius-sm);display:flex;flex-direction:column;align-items:center;gap:0.4rem;">
                    <div style="width:24px;height:24px;border-radius:50%;background:#f97316;"></div>
                    <span style="font-size:0.82rem;font-weight:700;color:#c2410c;">Cam Sunset</span>
                  </button>
                </div>
              </div>

              <!-- Font Size -->
              <div class="card">
                <div class="card-header">
                  <div>
                    <h3>Cỡ Chữ Hiển Thị</h3>
                    <p>Điều chỉnh kích thước chữ trên toàn bộ giao diện</p>
                  </div>
                </div>
                <div style="display:flex;gap:1rem;flex-wrap:wrap;">
                  <button class="btn btn-outline font-size-btn ${data.fontSize === 'small' ? 'active' : ''}" data-size="small" style="flex:1;padding:0.75rem;">
                    Nhỏ (14px)
                  </button>
                  <button class="btn btn-outline font-size-btn ${(!data.fontSize || data.fontSize === 'medium') ? 'active' : ''}" data-size="medium" style="flex:1;padding:0.75rem;">
                    Vừa (16px - Tiêu chuẩn)
                  </button>
                  <button class="btn btn-outline font-size-btn ${data.fontSize === 'large' ? 'active' : ''}" data-size="large" style="flex:1;padding:0.75rem;">
                    Lớn (18px)
                  </button>
                </div>
              </div>
            </div>
          ` : ''}

          <!-- TAB 3: THÔNG BÁO QUA GMAIL -->
          ${currentTab === 'notifications' ? `
            <div class="card" style="display:flex;flex-direction:column;gap:1.5rem;">
              <div class="card-header">
                <div>
                  <h3 style="display:flex;align-items:center;gap:0.4rem;">
                    Cài Đặt Thông Báo Qua Gmail
                  </h3>
                  <p>Hệ thống chỉ sử dụng kênh Gmail gửi email thật tới hộp thư của bạn</p>
                </div>
                <span class="badge badge-success">EmailJS Service</span>
              </div>

              <div style="display:flex;flex-direction:column;gap:1.25rem;">
                
                <!-- Toggle Gmail -->
                <div style="display:flex;align-items:center;justify-content:space-between;padding:1rem;background:var(--surface-muted);border-radius:var(--radius-sm);">
                  <div>
                    <div style="font-weight:700;font-size:0.92rem;color:var(--text-main);">Bật thông báo nhắc deadline qua Gmail</div>
                    <div style="font-size:0.8rem;color:var(--text-muted);margin-top:2px;">Tự động quét các bài tập và gửi thư nhắc nhở đến Gmail</div>
                  </div>
                  <input type="checkbox" id="settings-notify-email" ${data.settings?.notifyEmail !== false ? 'checked' : ''} style="width:20px;height:20px;cursor:pointer;">
                </div>

                <!-- Target Email Input -->
                <div>
                  <label style="font-size:0.85rem;font-weight:700;display:block;margin-bottom:0.35rem;">Địa chỉ Gmail nhận thông báo:</label>
                  <input type="email" class="input-field" id="settings-target-email" value="${data.settings?.targetEmail || currentUser.email || ''}" placeholder="vd: yourname@gmail.com" required>
                  <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">EcoStudy sẽ gửi thông báo deadline đến hòm thư này.</div>
                </div>

                <!-- Milestone selection: 1 day default -->
                <div>
                  <label style="font-size:0.85rem;font-weight:700;display:block;margin-bottom:0.35rem;">Mốc thời gian nhắc trước:</label>
                  <select class="input-field" id="settings-reminder-milestone">
                    <option value="1_day" selected>Trước 1 ngày (24 giờ trước deadline) - Khuyến nghị mặc định</option>
                    <option value="1_hour">Trước 1 giờ</option>
                    <option value="30_min">Trước 30 phút</option>
                  </select>
                </div>

                <!-- Sound toggle -->
                <div style="display:flex;align-items:center;justify-content:space-between;padding:0.75rem 1rem;background:var(--surface-muted);border-radius:var(--radius-sm);">
                  <div>
                    <div style="font-weight:700;font-size:0.85rem;color:var(--text-main);">Âm thanh chuông thông báo (Chime)</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);">Phát tiếng chuông báo khi có thông báo mới trên web</div>
                  </div>
                  <input type="checkbox" id="settings-notify-sound" ${data.settings?.notifySound !== false ? 'checked' : ''} style="width:18px;height:18px;cursor:pointer;">
                </div>

                <!-- Actions: Test Email & Save -->
                <div style="display:flex;gap:0.75rem;justify-content:flex-end;flex-wrap:wrap;margin-top:0.5rem;">
                  <button type="button" class="btn btn-secondary" id="btn-test-email">
                    Gửi Thử Gmail (Test)
                  </button>
                  <button type="button" class="btn btn-primary" id="btn-save-email-settings">
                    Lưu Cài Đặt Thông Báo
                  </button>
                </div>

              </div>
            </div>
          ` : ''}

          <!-- TAB 4: QUYỀN RIÊNG TƯ & QUẢN LÝ DỮ LIỆU -->
          ${currentTab === 'privacy' ? `
            <div class="card" style="display:flex;flex-direction:column;gap:1.5rem;">
              <div class="card-header">
                <div>
                  <h3>Quyền Riêng Tư & Quản Lý Dữ Liệu</h3>
                  <p>Bảo vệ thông tin cá nhân và quản trị dữ liệu học tập của bạn</p>
                </div>
              </div>

              <div style="display:flex;flex-direction:column;gap:1.25rem;">
                
                <!-- Toggle Privacy -->
                <div style="display:flex;align-items:center;justify-content:space-between;padding:1rem;background:var(--surface-muted);border-radius:var(--radius-sm);">
                  <div>
                    <div style="font-weight:700;font-size:0.9rem;color:var(--text-main);">Ẩn tiến độ học tập</div>
                    <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">Không chia sẻ kết quả học tập của bạn ra ngoài hoặc trên bảng xếp hạng</div>
                  </div>
                  <input type="checkbox" id="settings-hide-progress" ${data.settings?.hideStudyProgress ? 'checked' : ''} style="width:20px;height:20px;cursor:pointer;">
                </div>

                <!-- Toggle AI History -->
                <div style="display:flex;align-items:center;justify-content:space-between;padding:1rem;background:var(--surface-muted);border-radius:var(--radius-sm);">
                  <div>
                    <div style="font-weight:700;font-size:0.9rem;color:var(--text-main);">Cho phép AI sử dụng dữ liệu lịch sử học tập</div>
                    <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">AI dựa vào thói quen hoàn thành bài tập các tuần trước để cá nhân hóa lộ trình tối ưu</div>
                  </div>
                  <input type="checkbox" id="settings-ai-history" ${data.settings?.allowAiHistory !== false ? 'checked' : ''} style="width:20px;height:20px;cursor:pointer;">
                </div>

                <!-- Export Data -->
                <div style="padding:1rem;background:var(--surface-muted);border-radius:var(--radius-sm);">
                  <div style="font-weight:700;font-size:0.9rem;color:var(--text-main);margin-bottom:0.5rem;">Sao Lưu & Xuất Dữ Liệu (Export Data)</div>
                  <p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:0.75rem;">
                    Xuất toàn bộ bài tập, thời khóa biểu và báo cáo học tập ra file để lưu trữ trên máy tính.
                  </p>
                  <div style="display:flex;gap:0.75rem;flex-wrap:wrap;">
                    <button class="btn btn-secondary btn-sm" id="btn-export-json">Xuất file JSON (Toàn bộ dữ liệu)</button>
                    <button class="btn btn-outline btn-sm" id="btn-export-csv">Xuất Thời Khóa Biểu (CSV)</button>
                  </div>
                </div>

                <!-- Reset Weekly Data -->
                <div style="padding:1rem;background:#fef2f2;border:1px solid #fecaca;border-radius:var(--radius-sm);">
                  <div style="font-weight:700;font-size:0.9rem;color:#b91c1c;margin-bottom:0.25rem;">Đặt Lại Dữ Liệu Tuần (Reset Weekly)</div>
                  <p style="font-size:0.8rem;color:#7f1d1d;margin-bottom:0.75rem;">
                    Xóa các nhiệm vụ đã hoàn thành và làm mới bảng hoạt động khác để chuẩn bị cho tuần học mới.
                  </p>
                  <button class="btn btn-alert btn-sm" id="btn-reset-weekly">Đặt Lại Dữ Liệu Tuần Này</button>
                </div>

              </div>
            </div>
          ` : ''}

          <!-- TAB 5: QUẢN TRỊ VIÊN (ADMIN bichdinhnguyen176@gmail.com) -->
          ${currentTab === 'admin' && isAdmin ? `
            <div class="card" style="border:2px solid #a855f7;background:radial-gradient(circle at top right, rgba(168,85,247,0.08), transparent 70%);">
              <div class="card-header">
                <div>
                  <h3 style="display:flex;align-items:center;gap:0.5rem;color:#7c3aed;">
                    Quản Trị Hệ Thống (Admin bichdinhnguyen176@gmail.com)
                  </h3>
                  <p>Theo dõi và quản lý dữ liệu người dùng toàn hệ thống EcoStudy</p>
                </div>
                <span class="admin-badge">Admin Dashboard</span>
              </div>

              <div style="display:flex;flex-direction:column;gap:1rem;">
                <div style="font-size:0.85rem;font-weight:700;color:var(--text-main);">
                  Danh sách tài khoản đã đăng ký trên hệ thống (${store.accounts.length}):
                </div>

                <div style="display:flex;flex-direction:column;gap:0.5rem;max-height:280px;overflow-y:auto;">
                  ${store.accounts.map(acc => `
                    <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.9rem;background:var(--surface-muted);border-radius:var(--radius-sm);font-size:0.82rem;">
                      <div>
                        <strong>${acc.name}</strong>(${acc.email})
                        <div style="color:var(--text-muted);font-size:0.75rem;">Lớp: ${acc.grade || 'N/A'} • Ngày tạo: ${new Date(acc.createdAt).toLocaleDateString('vi-VN')}</div>
                      </div>
                      <span class="badge ${acc.role === 'admin' ? 'badge-alert' : 'badge-info'}">${acc.role || 'student'}</span>
                    </div>
                  `).join('')}
                </div>

                <div style="display:flex;gap:0.75rem;margin-top:0.5rem;">
                  <button class="btn btn-secondary btn-sm" id="btn-admin-sync">Đồng bộ đám mây Supabase</button>
                  <button class="btn btn-outline btn-sm" id="btn-admin-export">Xuất danh sách tài khoản JSON</button>
                </div>
              </div>
            </div>
          ` : ''}

        </div>
      </div>
    `;

    this.bindSettingsEvents(container, state);
  },

  bindSettingsEvents(container, state) {
    // Tab switching
    container.querySelectorAll('.settings-tab-btn').forEach(btn => {
      btn.onclick = () => {
        const tab = btn.getAttribute('data-tab');
        this.activeSettingsTab = tab;
        this.renderSettings(container, state);
      };
    });

    // Logout
    const logoutBtn = container.querySelector('#btn-user-logout');
    if (logoutBtn) {
      logoutBtn.onclick = () => {
        if (confirm("Bạn có chắc chắn muốn đăng xuất không?")) {
          store.logout();
          this.showToast("Đã đăng xuất thành công.", 'info');
        }
      };
    }

    // Avatar upload
    const avatarInput = container.querySelector('#settings-avatar-input');
    const chooseAvatarBtn = container.querySelector('#btn-choose-avatar');
    if (avatarInput && chooseAvatarBtn) {
      chooseAvatarBtn.onclick = () => avatarInput.click();
      avatarInput.onchange = (e) => {
        const file = e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (re) => {
            const avatarUrl = re.target.result;
            store.updateProfile({ avatarUrl });
            this.showToast("Đã cập nhật ảnh đại diện thành công!", 'success');
            this.render();
          };
          reader.readAsDataURL(file);
        }
      };
    }

    // Profile form
    const profileForm = container.querySelector('#settings-profile-form');
    if (profileForm) {
      profileForm.onsubmit = (e) => {
        e.preventDefault();
        const name = container.querySelector('#settings-name').value.trim();
        const grade = container.querySelector('#settings-grade').value;
        const school = container.querySelector('#settings-school').value.trim();
        const newPwd = container.querySelector('#settings-new-pwd').value;
        const confirmPwd = container.querySelector('#settings-confirm-pwd').value;

        if (newPwd) {
          if (newPwd.length < 8) {
            alert("Mật khẩu mới bắt buộc phải từ 8 ký tự trở lên.");
            return;
          }
          if (newPwd !== confirmPwd) {
            alert("Xác nhận mật khẩu mới không trùng khớp.");
            return;
          }
          store.updateProfile({ name, grade, school, password: newPwd });
        } else {
          store.updateProfile({ name, grade, school });
        }

        this.showToast("Đã lưu thông tin hồ sơ cá nhân thành công!", 'success');
        this.render();
      };
    }

    // Theme selector
    container.querySelectorAll('.theme-select-card').forEach(card => {
      card.onclick = () => {
        const theme = card.getAttribute('data-theme');
        store.setTheme(theme);
        this.showToast(`Đã chuyển sang giao diện ${theme === 'dark' ? 'Tối' : 'Sáng'}`, 'info');
        this.render();
      };
    });

    // Theme color selector
    container.querySelectorAll('.theme-color-card').forEach(btn => {
      btn.onclick = () => {
        const color = btn.getAttribute('data-color');
        store.setThemeColor(color);
        this.showToast("Đã cập nhật tông màu chủ đạo!", 'success');
        this.render();
      };
    });

    // Font size selector
    container.querySelectorAll('.font-size-btn').forEach(btn => {
      btn.onclick = () => {
        const size = btn.getAttribute('data-size');
        store.setFontSize(size);
        this.showToast(`Đã thiết lập cỡ chữ: ${size === 'small' ? 'Nhỏ' : size === 'large' ? 'Lớn' : 'Vừa'}`, 'info');
        this.render();
      };
    });

    // Test Email Button
    const testEmailBtn = container.querySelector('#btn-test-email');
    if (testEmailBtn) {
      testEmailBtn.onclick = async () => {
        const inputEmail = container.querySelector('#settings-target-email').value.trim();
        const targetEmail = inputEmail || currentUser?.email || '';
        if (!targetEmail) {
          this.showToast("Vui lòng nhập địa chỉ Gmail muốn nhận thông báo trước khi gửi thử.", 'warning');
          container.querySelector('#settings-target-email')?.focus();
          return;
        }

        testEmailBtn.disabled = true;
        testEmailBtn.textContent = "Đang gửi thử...";

        try {
          await sendEmailReminder({
            to_email: targetEmail,
            task_name: "Kiểm tra hệ thống nhắc nhở EcoStudy",
            deadline_time: "Trong 24 giờ tới",
            message: "Chào bạn! Đây là email thử nghiệm từ hệ thống thông báo EcoStudy. Hệ thống đã kết nối Gmail thành công!"
          });
          this.showToast(`Đã gửi email thử nghiệm thành công tới ${targetEmail}!`, 'success');
        } catch (err) {
          alert(`Gửi email không thành công:\n${err.message}`);
        } finally {
          testEmailBtn.disabled = false;
          testEmailBtn.textContent = "Gửi Thử Gmail (Test)";
        }
      };
    }

    const notifyEmailCheckbox = container.querySelector('#settings-notify-email');
    if (notifyEmailCheckbox) {
      notifyEmailCheckbox.onchange = () => {
        const inputEmail = container.querySelector('#settings-target-email')?.value.trim();
        const effectiveEmail = inputEmail || currentUser?.email || '';
        if (notifyEmailCheckbox.checked && !effectiveEmail) {
          notifyEmailCheckbox.checked = false;
          this.showToast("Vui lòng nhập địa chỉ Gmail muốn nhận thông báo trước khi bật tính năng này.", 'warning');
          container.querySelector('#settings-target-email')?.focus();
        }
      };
    }

    // Save Email Settings Button
    const saveEmailBtn = container.querySelector('#btn-save-email-settings');
    if (saveEmailBtn) {
      saveEmailBtn.onclick = () => {
        const notifyEmailEl = container.querySelector('#settings-notify-email');
        const notifyEmail = notifyEmailEl.checked;
        const inputEmail = container.querySelector('#settings-target-email').value.trim();
        const targetEmail = inputEmail || currentUser?.email || '';
        const reminderMilestone = container.querySelector('#settings-reminder-milestone').value;
        const notifySound = container.querySelector('#settings-notify-sound').checked;

        if (notifyEmail && !targetEmail) {
          notifyEmailEl.checked = false;
          this.showToast("Vui lòng nhập địa chỉ Gmail muốn nhận thông báo trước khi bật tính năng này.", 'warning');
          container.querySelector('#settings-target-email')?.focus();
          return;
        }

        store.saveSettings({
          notifyEmail,
          targetEmail,
          reminderMilestone,
          notifySound
        });

        this.showToast("Đã lưu thiết lập thông báo qua Gmail!", 'success');
      };
    }

    // Privacy & Data
    const hideProgressCheck = container.querySelector('#settings-hide-progress');
    if (hideProgressCheck) {
      hideProgressCheck.onchange = () => {
        store.saveSettings({ hideStudyProgress: hideProgressCheck.checked });
        this.showToast("Đã cập nhật tùy chọn hiển thị tiến độ.", 'info');
      };
    }

    const aiHistoryCheck = container.querySelector('#settings-ai-history');
    if (aiHistoryCheck) {
      aiHistoryCheck.onchange = () => {
        store.saveSettings({ allowAiHistory: aiHistoryCheck.checked });
        this.showToast("Đã cập nhật tùy chọn sử dụng lịch sử học tập cho AI.", 'info');
      };
    }

    // Export JSON
    const exportJsonBtn = container.querySelector('#btn-export-json');
    if (exportJsonBtn) {
      exportJsonBtn.onclick = () => {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(store.userData, null, 2));
        const a = document.createElement('a');
        a.href = dataStr;
        a.download = `ecostudy_data_${store.currentUser.id}_${new Date().toISOString().split('T')[0]}.json`;
        a.click();
      };
    }

    // Export CSV
    const exportCsvBtn = container.querySelector('#btn-export-csv');
    if (exportCsvBtn) {
      exportCsvBtn.onclick = () => {
        const timetable = store.userData?.timetable || [];
        const rows = [
          ["Thứ", "Bắt đầu", "Kết thúc", "Nhiệm vụ / Môn học", "Loại", "Đánh giá"]
        ];
        timetable.forEach(s => {
          rows.push([
            `Thứ ${s.dayOfWeek}`,
            s.startTime,
            s.endTime,
            `"${s.subject.replace(/"/g, '""')}"`,
            s.isFixed ? "Cố định" : "Hoạt động khác",
            s.completionEvaluation || "Chưa nhận xét"
          ]);
        });
        const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + rows.map(r => r.join(",")).join("\n");
        const a = document.createElement('a');
        a.href = encodeURI(csvContent);
        a.download = `ecostudy_timetable_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
      };
    }

    // Reset Weekly Data
    const resetWeeklyBtn = container.querySelector('#btn-reset-weekly');
    if (resetWeeklyBtn) {
      resetWeeklyBtn.onclick = () => {
        if (confirm("Bạn có chắc chắn muốn đặt lại dữ liệu tuần này không? Các hoạt động khác và nhận xét sẽ được dọn dẹp để bắt đầu tuần mới.")) {
          if (store.userData) {
            store.userData.timetable = store.userData.timetable.filter(s => s.isFixed);
            store.userData.tasks = store.userData.tasks.filter(t => t.status !== 'completed');
            store.saveUserData();
          }
          this.showToast("Đã làm mới dữ liệu tuần thành công!", 'success');
          this.render();
        }
      };
    }

    // Admin Sync & Export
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
                <div class="logo-badge" style="width:34px;height:34px;font-size:1.1rem;"></div>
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
                  <input type="text" class="input-field" id="forgot-identifier" placeholder="Email học sinh..." required>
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
        form.onsubmit = async (e) => {
          e.preventDefault();
          try {
            if (mode === 'login') {
              const id = container.querySelector('#auth-identifier').value;
              const pwd = container.querySelector('#auth-password').value;
              await store.login(id, pwd);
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
              const grade = container.querySelector('#reg-grade').value;
              const password = container.querySelector('#reg-password').value;

              if (password.length < 8) {
                alert("Mật khẩu bắt buộc phải có từ 8 chữ số/ký tự trở lên để đảm bảo an toàn.");
                return;
              }

              await store.register({ name, email, password, grade });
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
  // CHECK-IN MODAL (RESPONSIVE FOR MOBILE & SPACIOUS ON DESKTOP)
  // =========================================================================
  showCheckInModal() {
    const container = document.getElementById('modal-container');
    if (!container) return;

    let selectedEnergy = store.getState().data?.currentMode === 'low_energy' ? 'low' : 'good';

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content spacious-modal" style="max-width:680px;width:90%;">
          <div class="modal-header">
            <h3>Check-in Khởi Động Ngày Mới</h3>
            <button class="modal-close-btn" id="close-checkin-modal">✕</button>
          </div>

          <form id="checkin-modal-form">
            <div class="modal-body" style="display:flex;flex-direction:column;gap:1.2rem;">
              
              <div>
                <label style="font-size:0.88rem;font-weight:700;display:block;margin-bottom:0.5rem;">
                  1. Hôm nay năng lượng của bạn đang như thế nào?
                </label>
                <div class="checkin-energy-row" style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;width:100%;box-sizing:border-box;">
                  <button type="button" class="btn energy-select-card ${selectedEnergy === 'good' ? 'active' : ''}" data-energy="good" 
                          style="padding:1rem 0.5rem;border:2px solid ${selectedEnergy === 'good' ? '#10b981' : 'var(--border-light)'};border-radius:var(--radius-md);background:${selectedEnergy === 'good' ? '#d1fae5' : 'var(--surface-muted)'};cursor:pointer;text-align:center;box-sizing:border-box;min-width:0;">
                                        <div class="energy-title" style="font-weight:800;color:#065f46;font-size:0.9rem;">Năng lượng tốt</div>
                    <div class="energy-desc" style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Sẵn sàng làm bài</div>
                  </button>

                  <button type="button" class="btn energy-select-card ${selectedEnergy === 'low' ? 'active' : ''}" data-energy="low"
                          style="padding:1rem 0.5rem;border:2px solid ${selectedEnergy === 'low' ? '#f59e0b' : 'var(--border-light)'};border-radius:var(--radius-md);background:${selectedEnergy === 'low' ? '#fef3c7' : 'var(--surface-muted)'};cursor:pointer;text-align:center;box-sizing:border-box;min-width:0;">
                                        <div class="energy-title" style="font-weight:800;color:#92400e;font-size:0.9rem;">Ít năng lượng</div>
                    <div class="energy-desc" style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Cần ưu tiên bài gấp</div>
                  </button>
                </div>
              </div>

              <div class="grid-2" style="gap:1rem;">
                <div>
                  <label style="font-size:0.85rem;font-weight:700;display:block;margin-bottom:0.35rem;">
                    2. Giờ ngủ tối nay của bạn:
                  </label>
                  <input type="time" class="input-field" id="ci-sleeptime" value="23:00" required>
                </div>
                <div>
                  <label style="font-size:0.85rem;font-weight:700;display:block;margin-bottom:0.35rem;">
                    Giờ thức dậy sáng mai:
                  </label>
                  <input type="time" class="input-field" id="ci-waketime" value="06:30" required>
                </div>
              </div>

              <div style="background:#f0fdf4;padding:0.75rem;border-radius:var(--radius-sm);font-size:0.8rem;color:#047857;line-height:1.4;">
                 <strong>Tự động tính toán:</strong>Hệ thống sẽ tính số giờ từ thời điểm này tới giờ ngủ để phân tích tính khả thi và nhắc nhở nghỉ ngơi sau mỗi 60 phút học.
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

    const initDay = Number(defaultData.dayOfWeek || 2);
    const initSession = defaultData.session || 'Sáng';
    const initPeriod = defaultData.period || null;
    const initKhung = initPeriod ? `Tiết ${initPeriod}` : '';
    let selectedScheduleType = defaultData.scheduleType || 'Lịch trường';

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:460px;">
          <div class="modal-header">
            <h3>Thêm Lịch Học Vào Thời Khóa Biểu</h3>
            <button class="modal-close-btn" id="close-slot-modal">✕</button>
          </div>
          <form id="slot-modal-form">
            <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;">
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.35rem;">Loại lịch:</label>
                <div class="tkb-segmented-control" id="slot-add-type-seg">
                  <button type="button" class="tkb-seg-btn ${selectedScheduleType === 'Lịch trường' ? 'active' : ''}" data-type="Lịch trường">Lịch trường</button>
                  <button type="button" class="tkb-seg-btn ${selectedScheduleType === 'Học thêm' ? 'active' : ''}" data-type="Học thêm">Học thêm</button>
                </div>
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Môn học / Hoạt động:</label>
                <input type="text" class="input-field" id="slot-subject" placeholder="Toán, Ngữ văn, Tiếng Anh..." required>
              </div>
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Thứ trong tuần:</label>
                  <select class="input-field" id="slot-day">
                    <option value="2" ${initDay === 2 ? 'selected' : ''}>Thứ 2</option>
                    <option value="3" ${initDay === 3 ? 'selected' : ''}>Thứ 3</option>
                    <option value="4" ${initDay === 4 ? 'selected' : ''}>Thứ 4</option>
                    <option value="5" ${initDay === 5 ? 'selected' : ''}>Thứ 5</option>
                    <option value="6" ${initDay === 6 ? 'selected' : ''}>Thứ 6</option>
                    <option value="7" ${initDay === 7 ? 'selected' : ''}>Thứ 7</option>
                    <option value="8" ${initDay === 8 ? 'selected' : ''}>Chủ Nhật</option>
                  </select>
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Buổi:</label>
                  <select class="input-field" id="slot-session">
                    <option value="Sáng" ${initSession === 'Sáng' ? 'selected' : ''}>Sáng</option>
                    <option value="Chiều" ${initSession === 'Chiều' ? 'selected' : ''}>Chiều</option>
                    <option value="Tối" ${initSession === 'Tối' ? 'selected' : ''}>Tối</option>
                  </select>
                </div>
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Tiết học hoặc Khung giờ:</label>
                <input type="text" class="input-field" id="slot-khung" value="${initKhung}" placeholder="vd: Tiết 1-2 hoặc 18:30-20:00">
              </div>
              <div style="display:flex;gap:1rem;">
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ bắt đầu (không bắt buộc):</label>
                  <input type="time" class="input-field" id="slot-start" value="">
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Giờ kết thúc (không bắt buộc):</label>
                  <input type="time" class="input-field" id="slot-end" value="">
                </div>
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Phòng học / Ghi chú:</label>
                <input type="text" class="input-field" id="slot-room" placeholder="Phòng 204, Trung tâm...">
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

    container.querySelectorAll('#slot-add-type-seg .tkb-seg-btn').forEach(btn => {
      btn.onclick = () => {
        selectedScheduleType = btn.getAttribute('data-type');
        container.querySelectorAll('#slot-add-type-seg .tkb-seg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      };
    });

    const closeHandler = () => { container.innerHTML = ''; };
    container.querySelector('#close-slot-modal').onclick = closeHandler;
    container.querySelector('#cancel-slot-modal').onclick = closeHandler;

    container.querySelector('#slot-modal-form').onsubmit = (e) => {
      e.preventDefault();
      const subject = container.querySelector('#slot-subject').value.trim();
      const dayOfWeek = Number(container.querySelector('#slot-day').value);
      const session = container.querySelector('#slot-session').value;
      const khungGio = container.querySelector('#slot-khung').value.trim();
      const startTime = container.querySelector('#slot-start').value;
      const endTime = container.querySelector('#slot-end').value;
      const room = container.querySelector('#slot-room').value.trim();

      let periodStart = null;
      let periodEnd = null;
      const tietMatch = khungGio.match(/tiết\s*(\d+)(?:\s*[-~–]\s*(\d+))?/i);
      if (tietMatch) {
        periodStart = Math.min(5, Math.max(1, parseInt(tietMatch[1], 10)));
        periodEnd = Math.min(5, Math.max(periodStart, parseInt(tietMatch[2] || tietMatch[1], 10)));
      }

      store.addScheduleSlot({
        subject,
        dayOfWeek,
        session,
        khungGio,
        periodStart,
        periodEnd,
        startTime,
        endTime,
        room,
        scheduleType: selectedScheduleType,
        isFixed: true,
        deadline: new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0]
      });

      container.innerHTML = '';
      this.showToast(`Đã thêm "${subject}" (${selectedScheduleType}) vào Lịch học cố định!`, 'success');
      this.render();
    };
  },

  // Modal Thêm Bài Tập Đầy Đủ
  showFullTaskModal() {
    const container = document.getElementById('modal-container');
    if (!container) return;

    container.innerHTML = `
      <div class="modal-overlay">
        <div class="modal-content" style="max-width:500px;">
          <div class="modal-header">
            <h3>Thêm Nhiệm Vụ Học Tập Mới</h3>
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
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Thời lượng dự kiến (phút, không bắt buộc):</label>
                  <input type="number" class="input-field" id="task-minutes" value="" min="5" max="480" step="5" placeholder="Không bắt buộc">
                </div>
                <div style="flex:1;">
                  <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Mức độ quan trọng:</label>
                  <select class="input-field" id="task-importance">
                    <option value="9">Cực kỳ quan trọng (9/10)</option>
                    <option value="7" selected>Khá quan trọng (7/10)</option>
                    <option value="5">Bình thường (5/10)</option>
                  </select>
                </div>
              </div>
              <div>
                <label style="font-size:0.82rem;font-weight:700;display:block;margin-bottom:0.25rem;">Khung giờ thực hiện (không bắt buộc):</label>
                <div style="display:flex;gap:1rem;">
                  <div style="flex:1;">
                    <label style="font-size:0.75rem;color:var(--text-muted);display:block;margin-bottom:2px;">Giờ bắt đầu:</label>
                    <input type="time" class="input-field" id="task-start" value="">
                  </div>
                  <div style="flex:1;">
                    <label style="font-size:0.75rem;color:var(--text-muted);display:block;margin-bottom:2px;">Giờ kết thúc:</label>
                    <input type="time" class="input-field" id="task-end" value="">
                  </div>
                </div>
                <div id="task-end-suggestion" style="display:none;font-size:0.75rem;color:#047857;margin-top:4px;"></div>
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

    const startInput = container.querySelector('#task-start');
    const endInput = container.querySelector('#task-end');
    const minsInput = container.querySelector('#task-minutes');
    const suggestEl = container.querySelector('#task-end-suggestion');

    const updateEndSuggestion = () => {
      const startVal = startInput.value.trim();
      const minsVal = Number(minsInput.value);
      if (startVal && minsVal > 0 && !endInput.value.trim()) {
        const [h, m] = startVal.split(':').map(Number);
        const total = (h * 60 + m + minsVal) % (24 * 60);
        const sug = `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
        suggestEl.style.display = 'block';
        suggestEl.innerHTML = `Gợi ý giờ kết thúc: <strong>${sug}</strong> <button type="button" id="btn-apply-end-sug" style="background:none;border:none;color:#047857;text-decoration:underline;cursor:pointer;font-weight:700;padding:0;margin-left:4px;">Áp dụng</button>`;
        const applyBtn = suggestEl.querySelector('#btn-apply-end-sug');
        if (applyBtn) {
          applyBtn.onclick = () => {
            endInput.value = sug;
            suggestEl.style.display = 'none';
          };
        }
      } else {
        suggestEl.style.display = 'none';
      }
    };

    startInput.onchange = updateEndSuggestion;
    minsInput.oninput = updateEndSuggestion;
    endInput.onchange = updateEndSuggestion;

    container.querySelector('#full-task-form').onsubmit = (e) => {
      e.preventDefault();
      const title = container.querySelector('#task-title').value.trim();
      const subject = container.querySelector('#task-subject').value;
      const deadline = container.querySelector('#task-deadline').value;
      const minsRaw = container.querySelector('#task-minutes').value.trim();
      const estimatedMinutes = Number(minsRaw) > 0 ? Number(minsRaw) : null;
      const importance = Number(container.querySelector('#task-importance').value) || 7;
      const startTime = container.querySelector('#task-start').value.trim();
      const endTime = container.querySelector('#task-end').value.trim();

      let timeSlot = '';
      if (startTime && endTime) timeSlot = `${startTime} - ${endTime}`;
      else if (startTime) timeSlot = `Từ ${startTime}`;

      store.addTask({
        title,
        subject,
        deadline,
        estimatedMinutes,
        startTime,
        endTime,
        timeSlot,
        importance,
        status: 'not_started'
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
            <h3>Hướng Dẫn Nhanh EcoStudy</h3>
            <button class="modal-close-btn" id="close-tour-modal">✕</button>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:1rem;line-height:1.6;font-size:0.9rem;">
            <p><strong>Chào mừng bạn đến với EcoStudy AI. </strong>Dưới đây là các tính năng chính:</p>
            <ol style="margin-left:1.25rem;display:flex;flex-direction:column;gap:0.5rem;">
              <li><strong>Lịch học cố định & Các hoạt động khác:</strong>Đối với lịch học cố định: Bấm Tải file Excel mẫu, điền lịch trường & lịch học thêm theo các mục chọn sẵn, sau đó bấm Nhập File Dữ Liệu (hoặc bấm trực tiếp vào từng ô trên lưới để thêm/sửa).<p>Đối với lịch các hoạt động khác: Thời khóa biểu có chức năng thêm/ xóa nhiệm vụ nhanh chóng.</p></li>
              <li><strong>Cập nhật Sức khỏe & Giờ ngủ:</strong>Chọn trạng thái năng lượng hôm nay (Năng lượng tốt / Ít năng lượng) và nhập giờ đi ngủ – thức dậy tại trang Sức khỏe & Giấc ngủ.</li>
              <li><strong>Quản lý học tập:</strong>Vào trang Quản lí học tập, đặt thời gian cho từng nhiệm vụ để chạy đồng hồ đếm ngược, sau đó tick hoàn thành khi làm xong.</li>
              <li><strong>Xem Báo cáo tuần & Nhận nhắc hạn:</strong>Cuối tuần mở trang Báo cáo học tập để tự đánh giá mức độ hoàn thành từng việc; bật Thông báo qua Gmail trong phần Cài đặt.</li>
            </ol>
          </div>
          <div class="modal-footer">
            <button class="btn btn-primary" id="btn-finish-tour">Đã Hiểu, Bắt Đầu Thôi </button>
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
