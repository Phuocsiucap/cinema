import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  ChevronLeft,
  Clock,
  DollarSign,
  Film,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Tag,
  Ticket,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface AdminLayoutProps {
  children: React.ReactNode;
}

const menuItems = [
  { icon: LayoutDashboard, label: 'Tổng quan', path: '/admin' },
  { icon: Film, label: 'Phim & Crawl', path: '/admin/movies' },
  { icon: Building2, label: 'Cụm rạp', path: '/admin/cinemas' },
  { icon: Clock, label: 'Suất chiếu', path: '/admin/showtimes' },
  { icon: Ticket, label: 'Quản lý Vé', path: '/admin/tickets' },
  { icon: Tag, label: 'Khuyến mãi', path: '/admin/promotions' },
  { icon: DollarSign, label: 'Doanh thu', path: '/admin/revenue' },
  { icon: Users, label: 'Người dùng', path: '/admin/users' },
];

export function AdminLayout({ children }: AdminLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex h-screen bg-[#0f0f0f] overflow-hidden">
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-20'
        } bg-[#1a1a1a] border-r border-gray-800 transition-all duration-300 flex flex-col shrink-0 relative`}
      >
        <div className="p-4 border-b border-gray-800 flex items-center gap-3 shrink-0">
          <div className="w-10 h-10 bg-red-600 rounded-full flex items-center justify-center shrink-0">
            <Film size={20} className="text-white" />
          </div>
          {sidebarOpen && (
            <div>
              <h1 className="text-white font-bold">Admin Panel</h1>
              <p className="text-gray-500 text-xs">Cinema & Crawler</p>
            </div>
          )}
        </div>

        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          {menuItems.map((item) => {
            const isActive =
              location.pathname === item.path ||
              (item.path !== '/admin' && location.pathname.startsWith(item.path));
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center gap-3 px-4 py-3 rounded-[2rem] transition-all text-sm font-medium ${
                  isActive
                    ? 'bg-red-600 text-white'
                    : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                }`}
              >
                <item.icon size={19} />
                {sidebarOpen && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-gray-800 space-y-1 shrink-0">
          <Link
            to="/"
            className="flex items-center gap-3 px-4 py-2.5 rounded-[2rem] text-gray-400 hover:bg-gray-800 hover:text-white transition-all text-sm"
          >
            <Home size={19} />
            {sidebarOpen && <span>Về Trang Chủ</span>}
          </Link>
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-2.5 rounded-[2rem] text-gray-400 hover:bg-gray-800 hover:text-white transition-all w-full text-sm"
          >
            <LogOut size={19} />
            {sidebarOpen && <span>Đăng xuất</span>}
          </button>
        </div>

        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="absolute top-6 -right-3 w-6 h-6 bg-gray-800 border border-gray-700 rounded-full flex items-center justify-center text-gray-400 hover:text-white z-10"
        >
          {sidebarOpen ? <ChevronLeft size={14} /> : <Menu size={14} />}
        </button>
      </aside>

      <main className="flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
