import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../../components/layouts/AuthLayout';
import { Button, Input } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';

export function RegisterPage() {
  const navigate = useNavigate();
  const { register, isLoading, error, clearError } = useAuth();

  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    phone_number: '',
    password: '',
    confirmPassword: '',
  });

  const [formErrors, setFormErrors] = useState({
    full_name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const validateForm = () => {
    const errors = { full_name: '', email: '', password: '', confirmPassword: '' };
    let valid = true;

    if (!formData.full_name.trim()) {
      errors.full_name = 'Vui lòng nhập họ tên';
      valid = false;
    }
    if (!formData.email || !/\S+@\S+\.\S+/.test(formData.email)) {
      errors.email = 'Vui lòng nhập email hợp lệ';
      valid = false;
    }
    if (!formData.password || formData.password.length < 6) {
      errors.password = 'Mật khẩu tối thiểu 6 ký tự';
      valid = false;
    }
    if (formData.password !== formData.confirmPassword) {
      errors.confirmPassword = 'Mật khẩu xác nhận không khớp';
      valid = false;
    }

    setFormErrors(errors);
    return valid;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    if (!validateForm()) return;

    try {
      await register({
        full_name: formData.full_name.trim(),
        email: formData.email.trim(),
        password: formData.password,
        phone_number: formData.phone_number.trim() || undefined,
      });
      navigate('/');
    } catch {
      // Handled by AuthContext
    }
  };

  return (
    <AuthLayout title="Tạo tài khoản mới" subtitle="Kích hoạt ngay lập tức — không cần chờ OTP">
      {error && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/40 rounded text-red-400 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Họ và tên"
          type="text"
          placeholder="Nguyễn Văn A"
          value={formData.full_name}
          onChange={(e) => setFormData((p) => ({ ...p, full_name: e.target.value }))}
          error={formErrors.full_name}
        />

        <Input
          label="Email"
          type="email"
          placeholder="ban@example.com"
          value={formData.email}
          onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
          error={formErrors.email}
        />

        <Input
          label="Số điện thoại (Tùy chọn)"
          type="tel"
          placeholder="0901 234 567"
          value={formData.phone_number}
          onChange={(e) => setFormData((p) => ({ ...p, phone_number: e.target.value }))}
        />

        <Input
          label="Mật khẩu"
          type="password"
          placeholder="Tối thiểu 6 ký tự"
          value={formData.password}
          onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
          error={formErrors.password}
        />

        <Input
          label="Xác nhận mật khẩu"
          type="password"
          placeholder="Nhập lại mật khẩu"
          value={formData.confirmPassword}
          onChange={(e) => setFormData((p) => ({ ...p, confirmPassword: e.target.value }))}
          error={formErrors.confirmPassword}
        />

        <Button type="submit" variant="primary" isLoading={isLoading}>
          Đăng ký tài khoản
        </Button>
      </form>

      <p className="mt-6 text-center text-gray-400 text-sm">
        Đã có tài khoản?{' '}
        <Link to="/login" className="text-red-400 hover:text-red-300 font-medium">
          Đăng nhập
        </Link>
      </p>
    </AuthLayout>
  );
}

export default RegisterPage;
