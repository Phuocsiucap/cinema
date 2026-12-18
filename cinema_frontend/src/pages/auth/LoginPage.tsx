import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../../components/layouts/AuthLayout';
import { Button, Input } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';

export function LoginPage() {
  const navigate = useNavigate();
  const { user, login, isLoading, error, clearError } = useAuth();

  const [formData, setFormData] = useState({ email: '', password: '' });
  const [formErrors, setFormErrors] = useState({ email: '', password: '' });

  useEffect(() => {
    if (user && !isLoading) {
      navigate(user.role?.toLowerCase() === 'admin' ? '/admin' : '/');
    }
  }, [user, isLoading, navigate]);

  const validateForm = () => {
    const errors = { email: '', password: '' };
    let valid = true;
    if (!formData.email) {
      errors.email = 'Vui lòng nhập email';
      valid = false;
    }
    if (!formData.password) {
      errors.password = 'Vui lòng nhập mật khẩu';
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
      await login(formData);
    } catch {
      // Handled by AuthContext
    }
  };

  return (
    <AuthLayout title="Chào mừng trở lại" subtitle="Đăng nhập tài khoản để đặt vé nhanh chóng">
      {error && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/40 rounded text-red-400 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email"
          type="email"
          placeholder="ban@example.com"
          value={formData.email}
          onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
          error={formErrors.email}
          autoComplete="email"
        />

        <Input
          label="Mật khẩu"
          type="password"
          placeholder="Nhập mật khẩu"
          value={formData.password}
          onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
          error={formErrors.password}
          autoComplete="current-password"
        />

        <Button type="submit" variant="primary" isLoading={isLoading}>
          Đăng nhập
        </Button>
      </form>

      <p className="mt-6 text-center text-gray-400 text-sm">
        Chưa có tài khoản?{' '}
        <Link to="/register" className="text-red-400 hover:text-red-300 font-medium">
          Đăng ký ngay
        </Link>
      </p>
    </AuthLayout>
  );
}

export default LoginPage;
