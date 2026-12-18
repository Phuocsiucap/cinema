import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Edit,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { cinemaService } from '../../services';
import type { Cinema } from '../../types/cinema';

export function CinemasPage() {
  const navigate = useNavigate();
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSeeding, setIsSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [cityFilter, setCityFilter] = useState<string>('all');

  // Quick Add Cinema Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newCinema, setNewCinema] = useState({
    name: '',
    city: 'TP. Hồ Chí Minh',
    address: '',
    description: '',
    room_count: 3,
    rows_per_room: 8,
    seats_per_row: 10,
  });

  // Delete Modal
  const [selectedCinema, setSelectedCinema] = useState<Cinema | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    fetchCinemas();
  }, []);

  const fetchCinemas = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await cinemaService.getCinemas();
      setCinemas(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách rạp');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSeedCinemas = async () => {
    try {
      setIsSeeding(true);
      setError(null);
      const data = await cinemaService.seedCinemas();
      setCinemas(data);
      setSuccessMsg('Đã khởi tạo hệ thống cụm rạp mẫu kèm phòng chiếu & sơ đồ ghế chuẩn!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Khởi tạo rạp mẫu thất bại');
    } finally {
      setIsSeeding(false);
    }
  };

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCinema.name.trim() || !newCinema.address.trim()) {
      setError('Vui lòng nhập tên rạp và địa chỉ');
      return;
    }
    try {
      setIsCreating(true);
      setError(null);
      await cinemaService.createCinema(newCinema);
      setShowAddModal(false);
      setNewCinema({
        name: '',
        city: 'TP. Hồ Chí Minh',
        address: '',
        description: '',
        room_count: 3,
        rows_per_room: 8,
        seats_per_row: 10,
      });
      await fetchCinemas();
      setSuccessMsg('Đã tạo rạp mới kèm toàn bộ phòng và sơ đồ ghế tự động!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tạo rạp thất bại');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedCinema) return;
    try {
      setIsDeleting(true);
      setError(null);
      await cinemaService.deleteCinema(selectedCinema.id);
      setCinemas((prev) => prev.filter((c) => c.id !== selectedCinema.id));
      setSelectedCinema(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa rạp');
      setSelectedCinema(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const cities = [...new Set(cinemas.map((c) => c.city))];
  const filteredCinemas = cinemas.filter((cinema) => {
    const matchesSearch =
      cinema.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (cinema.address || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCity = cityFilter === 'all' || cinema.city === cityFilter;
    return matchesSearch && matchesCity;
  });

  return (
    <AdminLayout>
      <div className="p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">Quản Lý Cụm Rạp & Phòng Chiếu</h1>
            <p className="text-gray-400 mt-1">
              Khởi tạo nhanh cụm rạp mẫu hoặc tạo rạp mới tự động sinh sẵn phòng & ghế VIP/Couple.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleSeedCinemas}
              disabled={isSeeding}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded transition-colors font-medium text-sm disabled:opacity-60"
            >
              {isSeeding ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
              Khởi Tạo 4 Rạp Mẫu
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-500 text-white rounded transition-colors font-medium text-sm"
            >
              <Plus size={18} />
              Tạo Rạp Nhanh
            </button>
          </div>
        </div>

        {successMsg && (
          <div className="p-4 bg-emerald-500/15 border border-emerald-500/40 rounded text-emerald-300 text-sm flex justify-between items-center">
            <span>{successMsg}</span>
            <button onClick={() => setSuccessMsg(null)}>
              <X size={16} />
            </button>
          </div>
        )}

        {error && (
          <div className="p-4 bg-red-500/15 border border-red-500/40 rounded text-red-300 text-sm flex justify-between items-center">
            <span>{error}</span>
            <button onClick={() => setError(null)}>
              <X size={16} />
            </button>
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Tìm theo tên rạp hoặc địa chỉ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-11 pr-4 py-2.5 bg-[#1a1a1a] border border-gray-800 rounded text-white placeholder-gray-500 focus:outline-none focus:border-red-500"
            />
          </div>
          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="px-4 py-2.5 bg-[#1a1a1a] border border-gray-800 rounded text-white focus:outline-none focus:border-red-500"
          >
            <option value="all">Tất cả thành phố</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 size={36} className="animate-spin text-red-500" />
          </div>
        ) : filteredCinemas.length === 0 ? (
          <div className="text-center py-20 bg-[#1a1a1a] border border-gray-800 rounded">
            <Building2 size={56} className="mx-auto mb-4 text-gray-600" />
            <h3 className="text-xl font-medium text-white mb-2">Chưa có rạp chiếu nào</h3>
            <p className="text-gray-400 mb-6">
              Bấm <strong>"Khởi Tạo 4 Rạp Mẫu"</strong> để hệ thống tự sinh rạp, phòng và sơ đồ ghế trong 1 giây!
            </p>
          </div>
        ) : (
          <div className="bg-[#1a1a1a] border border-gray-800 rounded overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                  <th className="text-left px-6 py-4">Tên cụm rạp</th>
                  <th className="text-left px-4 py-4">Thành phố</th>
                  <th className="text-left px-4 py-4">Địa chỉ</th>
                  <th className="text-center px-4 py-4">Số phòng</th>
                  <th className="text-center px-4 py-4">Tổng ghế</th>
                  <th className="text-right px-6 py-4">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredCinemas.map((cinema) => {
                  const roomCount = cinema.rooms?.length || cinema.total_rooms || 0;
                  const totalSeats = (cinema.rooms || []).reduce((sum, r) => sum + (r.seat_count || 0), 0);
                  return (
                    <tr key={cinema.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                      <td className="px-6 py-4 text-white font-medium">{cinema.name}</td>
                      <td className="px-4 py-4 text-gray-300 text-sm">{cinema.city}</td>
                      <td className="px-4 py-4 text-gray-400 text-sm">{cinema.address}</td>
                      <td className="px-4 py-4 text-center text-white font-medium">{roomCount}</td>
                      <td className="px-4 py-4 text-center text-gray-300 text-sm">{totalSeats} ghế</td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => navigate(`/admin/cinemas/${cinema.id}/edit`)}
                            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded"
                            title="Chi tiết phòng & ghế"
                          >
                            <Edit size={17} />
                          </button>
                          <button
                            onClick={() => setSelectedCinema(cinema)}
                            className="p-2 text-red-400 hover:bg-red-500/20 rounded"
                            title="Xóa rạp"
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Quick Create Cinema Modal */}
        {showAddModal && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
            <form
              onSubmit={handleQuickCreate}
              className="bg-[#1a1a1a] border border-gray-700 rounded p-6 max-w-lg w-full space-y-4"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-bold text-white">Tạo Nhanh Cụm Rạp & Phòng Ghế</h3>
                <button type="button" onClick={() => setShowAddModal(false)} className="text-gray-400 hover:text-white">
                  <X size={20} />
                </button>
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1">Tên rạp *</label>
                <input
                  type="text"
                  required
                  placeholder="VD: CGV Aeon Mall Tân Phú"
                  value={newCinema.name}
                  onChange={(e) => setNewCinema((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Thành phố *</label>
                  <input
                    type="text"
                    required
                    value={newCinema.city}
                    onChange={(e) => setNewCinema((p) => ({ ...p, city: e.target.value }))}
                    className="w-full px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Số phòng tự tạo</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={newCinema.room_count}
                    onChange={(e) => setNewCinema((p) => ({ ...p, room_count: Number(e.target.value) }))}
                    className="w-full px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1">Địa chỉ *</label>
                <input
                  type="text"
                  required
                  placeholder="Số nhà, đường, quận..."
                  value={newCinema.address}
                  onChange={(e) => setNewCinema((p) => ({ ...p, address: e.target.value }))}
                  className="w-full px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Số hàng ghế / phòng</label>
                  <input
                    type="number"
                    min={4}
                    max={14}
                    value={newCinema.rows_per_room}
                    onChange={(e) => setNewCinema((p) => ({ ...p, rows_per_room: Number(e.target.value) }))}
                    className="w-full px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Số ghế mỗi hàng</label>
                  <input
                    type="number"
                    min={6}
                    max={20}
                    value={newCinema.seats_per_row}
                    onChange={(e) => setNewCinema((p) => ({ ...p, seats_per_row: Number(e.target.value) }))}
                    className="w-full px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                  />
                </div>
              </div>

              <p className="text-xs text-gray-500">
                Hệ thống sẽ tự động bố trí 2 hàng đầu Ghế Thường, các hàng giữa Ghế VIP và hàng cuối Ghế Đôi (Couple).
              </p>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-gray-800 text-white rounded text-sm"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="flex items-center gap-2 px-5 py-2 bg-red-600 hover:bg-red-500 text-white rounded text-sm font-medium"
                >
                  {isCreating && <Loader2 size={15} className="animate-spin" />}
                  Tạo Rạp & Phòng
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Delete Modal */}
        {selectedCinema && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
            <div className="bg-[#1a1a1a] border border-gray-800 rounded p-6 max-w-md w-full">
              <h3 className="text-xl font-bold text-white mb-2">Xác nhận xóa rạp</h3>
              <p className="text-gray-400 mb-6">
                Bạn có chắc muốn xóa rạp <strong className="text-white">"{selectedCinema.name}"</strong>?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setSelectedCinema(null)}
                  className="flex-1 px-4 py-2 bg-gray-800 text-white rounded"
                >
                  Hủy
                </button>
                <button
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded"
                >
                  {isDeleting ? 'Đang xóa...' : 'Xóa rạp'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

export default CinemasPage;
