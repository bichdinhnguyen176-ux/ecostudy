/**
 * CẤU HÌNH GỬI EMAIL NHẮC DEADLINE QUA EMAILJS
 * 
 * Hướng dẫn tạo template trên https://www.emailjs.com:
 * 1. Đăng ký tài khoản EmailJS (miễn phí).
 * 2. Thêm Email Service (kết nối Gmail cá nhân).
 * 3. Tạo Email Template với các biến tham số sau:
 *    - {{to_email}} : Địa chỉ email của người nhận
 *    - {{task_name}} : Tên nhiệm vụ / bài tập cần nộp
 *    - {{deadline_time}} : Thời hạn deadline (ngày / giờ)
 *    - {{message}} : Nội dung chi tiết lời nhắn nhắc nhở
 * 4. Điền Service ID, Template ID, và Public Key vào bên dưới.
 */

export const EMAIL_CONFIG = {
  // Thay thế bằng thông tin thực tế từ tài khoản EmailJS của bạn:
  serviceId: "service_ecostudy",
  templateId: "template_ecostudy",
  publicKey: "sb_emailjs_public_key",
  enabled: true
};

/**
 * Hàm gửi email trực tiếp qua EmailJS REST API
 */
export async function sendEmailReminder({ to_email, task_name, deadline_time, message }) {
  if (!to_email) {
    throw new Error("Chưa có địa chỉ Gmail nhận thông báo.");
  }

  // Đọc cấu hình từ localStorage nếu người dùng đã lưu tùy chỉnh trong Cài đặt
  let config = { ...EMAIL_CONFIG };
  try {
    const savedConfig = localStorage.getItem("ECOSTUDY_EMAIL_CONFIG");
    if (savedConfig) {
      config = { ...config, ...JSON.parse(savedConfig) };
    }
  } catch (e) {}

  const payload = {
    service_id: config.serviceId,
    template_id: config.templateId,
    user_id: config.publicKey,
    template_params: {
      to_email: to_email,
      task_name: task_name,
      deadline_time: deadline_time,
      message: message || `Chào bạn, bạn có nhiệm vụ "${task_name}" cần hoàn thành vào lúc ${deadline_time}. Hãy truy cập web để kiểm tra và cập nhật tiến độ nhé!`
    }
  };

  const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`EmailJS phản hồi lỗi (${response.status}): ${errorText || 'Vui lòng kiểm tra lại Service ID, Template ID hoặc Public Key.'}`);
  }

  return true;
}
