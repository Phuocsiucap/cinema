import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Film } from 'lucide-react';

interface AuthLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
}

export function AuthLayout({ children, title, subtitle }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-gray-950 flex">
      {/* Left Side - Cinema Branding */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gray-900">
        <img
          src="/img/authbackground1.png"
          alt="Cinema background"
          className="absolute inset-0 w-full h-full object-cover opacity-50"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = 'none';
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-br from-red-950/70 via-gray-950/80 to-black/95" />

        <div className="relative z-10 flex flex-col justify-center px-16">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-12 h-12 bg-red-600 rounded flex items-center justify-center shadow-lg shadow-red-600/30">
              <Film className="text-white" size={24} />
            </div>
            <span className="text-2xl font-bold text-white tracking-wide">CinePass</span>
          </div>

          <h1 className="text-4xl lg:text-5xl font-bold text-white leading-tight">
            Trải Nghiệm Điện Ảnh
            <br />
            <span className="text-red-500">Đỉnh Cao & Nhanh Chóng</span>
          </h1>

          <p className="mt-6 text-gray-400 text-lg max-w-md">
            Đặt vé rạp chỉ trong vài giây, chọn ghế trực quan và nhận vé điện tử QR ngay lập tức.
          </p>
        </div>
      </div>

      {/* Right Side - Form */}
      <div className="w-full lg:w-1/2 flex flex-col">
        <div className="p-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-4 py-2 rounded border border-gray-800 text-gray-300 hover:bg-gray-900 transition-colors text-sm"
          >
            <ArrowLeft size={16} />
            Trang chủ
          </Link>
        </div>

        <div className="flex-1 flex items-center justify-center px-6 py-8">
          <div className="w-full max-w-md">
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-white">{title}</h2>
              {subtitle && <p className="mt-2 text-gray-400 text-sm">{subtitle}</p>}
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export default AuthLayout;
