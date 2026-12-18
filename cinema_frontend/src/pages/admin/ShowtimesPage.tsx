import { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { cinemaService } from '../../services/cinemaService';
import { movieService } from '../../services/movieService';
import { showtimeService, type Showtime } from '../../services/showtimeService';
import type { Cinema } from '../../types/cinema';
import type { Movie } from '../../types/movie';

const PRESET_SLOTS = ['09:30', '12:30', '15:30', '18:30', '21:15', '23:15'];

export function ShowtimesPage() {
  const [showtimes, setShowtimes] = useState<Showtime[]>([]);
  const [cinemas, setCinemas] = useState<Cinema[]>([]);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [filterCinemaId, setFilterCinemaId] = useState('');
  const [filterMovieId, setFilterMovieId] = useState('');
  const [filterDate, setFilterDate] = useState('');

  // Auto-generate state
  const [autoCinemaId, setAutoCinemaId] = useState('');
  const [autoMovieId, setAutoMovieId] = useState('');
  const [autoDays, setAutoDays] = useState(5);
  const [autoPrice, setAutoPrice] = useState(75000);
  const [selectedSlots, setSelectedSlots] = useState<string[]>([
    '09:30',
    '12:30',
    '15:30',
    '18:30',
    '21:15',
  ]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Single Showtime Modal
  const [showSingleModal, setShowSingleModal] = useState(false);
  const [singleForm, setSingleForm] = useState({
    movie_id: '',
    cinema_id: '',
    room_id: '',
    start_time: '',
    price: 75000,
  });
  const [isCreatingSingle, setIsCreatingSingle] = useState(false);

  useEffect(() => {
    const loadMetadata = async () => {
      try {
        const [cinemasRes, moviesRes] = await Promise.all([
          cinemaService.getCinemas(),
          movieService.getMovies({ page: 1, size: 100 }),
        ]);
        setCinemas(cinemasRes);
        setMovies(moviesRes.items || []);
      } catch (err) {
        console.error(err);
      }
    };
    loadMetadata();
  }, []);

  const fetchShowtimes = async () => {
    try {
      setIsLoading(true);
      const data = await showtimeService.listShowtimes({
        cinema_id: filterCinemaId || undefined,
        movie_id: filterMovieId || undefined,
        date: filterDate || undefined,
        upcoming_only: !filterDate,
        limit: 200,
      });
      setShowtimes(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải lịch chiếu');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchShowtimes();
  }, [filterCinemaId, filterMovieId, filterDate]);

  const toggleSlot = (slot: string) => {
    setSelectedSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot].sort()
    );
  };

  const handleAutoGenerate = async () => {
    if (selectedSlots.length === 0) {
      setError('Vui lòng chọn ít nhất 1 khung giờ chiếu');
      return;
    }
    setIsGenerating(true);
    setError(null);
    setStatusBanner(null);
    try {
      const res = await showtimeService.autoGenerateShowtimes({
        cinema_ids: autoCinemaId ? [autoCinemaId] : undefined,
        movie_ids: autoMovieId ? [autoMovieId] : undefined,
        days: autoDays,
        time_slots: selectedSlots,
        base_price: autoPrice,
      });
      setStatusBanner(res.message);
      await fetchShowtimes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tạo lịch chiếu tự động thất bại');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCreateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleForm.movie_id || !singleForm.room_id || !singleForm.start_time) {
      setError('Vui lòng chọn đầy đủ phim, phòng và thời gian chiếu');
      return;
    }
    setIsCreatingSingle(true);
    setError(null);
    try {
      await showtimeService.createShowtime({
        movie_id: singleForm.movie_id,
        room_id: singleForm.room_id,
        start_time: singleForm.start_time,
        price: singleForm.price,
      });
      setShowSingleModal(false);
      await fetchShowtimes();
      setStatusBanner('Đã thêm suất chiếu mới thành công!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo suất chiếu');
    } finally {
      setIsCreatingSingle(false);
    }
  };

  const handleDeleteShowtime = async (id: string) => {
    try {
      setError(null);
      await showtimeService.deleteShowtime(id);
      setShowtimes((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa suất chiếu');
    }
  };

  const selectedCinemaForModal = cinemas.find((c) => c.id === singleForm.cinema_id);

  return (
    <AdminLayout>
      <div className="p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">Quản Lý & Xếp Lịch Chiếu Tự Động</h1>
            <p className="text-gray-400 mt-1">
              Tự động phân bổ phim vào các phòng chiếu và khung giờ mà không lo trùng lịch.
            </p>
          </div>
          <button
            onClick={() => setShowSingleModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-gray-800 hover:bg-gray-700 border border-gray-700 text-white rounded text-sm font-medium"
          >
            <Plus size={17} />
            Thêm 1 Suất Lẻ
          </button>
        </div>

        {/* AUTO-GENERATE SHOWTIMES PANEL */}
        <div className="bg-gradient-to-br from-[#23192d] to-[#16131d] rounded p-6 border border-purple-500/30 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-purple-600/20 rounded text-purple-400">
              <Sparkles size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Tự Động Xếp Lịch Chiếu Hàng Loạt</h2>
              <p className="text-xs text-gray-400">
                Tự tính thời lượng từng phim + 15 phút dọn phòng để chống trùng lịch tuyệt đối.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-gray-300 mb-1.5">Áp dụng cho Rạp</label>
              <select
                value={autoCinemaId}
                onChange={(e) => setAutoCinemaId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
              >
                <option value="">Tất cả rạp đang hoạt động</option>
                {cinemas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.city})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-gray-300 mb-1.5">Áp dụng cho Phim</label>
              <select
                value={autoMovieId}
                onChange={(e) => setAutoMovieId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
              >
                <option value="">Tất cả phim Đang Chiếu</option>
                {movies.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-gray-300 mb-1.5">Số ngày tiếp theo</label>
              <select
                value={autoDays}
                onChange={(e) => setAutoDays(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
              >
                {[1, 3, 5, 7, 10, 14].map((d) => (
                  <option key={d} value={d}>
                    {d} ngày tới
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-gray-300 mb-1.5">Giá vé cơ bản (VNĐ)</label>
              <input
                type="number"
                step={5000}
                min={30000}
                value={autoPrice}
                onChange={(e) => setAutoPrice(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-gray-400 mr-1">Khung giờ chiếu:</span>
              {PRESET_SLOTS.map((slot) => {
                const active = selectedSlots.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => toggleSlot(slot)}
                    className={`px-3 py-1.5 rounded text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-purple-600 text-white border-purple-500'
                        : 'bg-[#0d1117] text-gray-400 border-gray-700 hover:text-white'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAutoGenerate}
              disabled={isGenerating}
              className="flex items-center justify-center gap-2 px-6 py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded text-sm transition-colors disabled:opacity-60 shrink-0 cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Đang xếp lịch...
                </>
              ) : (
                <>
                  <Sparkles size={17} />
                  Tự Động Xếp Lịch Chiếu
                </>
              )}
            </button>
          </div>

          {statusBanner && (
            <div className="p-3.5 bg-emerald-500/15 border border-emerald-500/30 rounded text-emerald-300 text-sm flex items-center gap-2">
              <CheckCircle2 size={17} />
              <span>{statusBanner}</span>
            </div>
          )}
        </div>

        {error && (
          <div className="p-4 bg-red-500/15 border border-red-500/40 rounded text-red-300 text-sm flex justify-between items-center">
            <span>{error}</span>
            <button onClick={() => setError(null)}>
              <X size={16} />
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="bg-[#1a1a1a] rounded p-4 border border-gray-800 grid grid-cols-1 md:grid-cols-3 gap-4">
          <select
            value={filterCinemaId}
            onChange={(e) => setFilterCinemaId(e.target.value)}
            className="px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
          >
            <option value="">Tất cả cụm rạp</option>
            {cinemas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={filterMovieId}
            onChange={(e) => setFilterMovieId(e.target.value)}
            className="px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
          >
            <option value="">Tất cả phim</option>
            {movies.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="flex-1 px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
            />
            {filterDate && (
              <button
                onClick={() => setFilterDate('')}
                className="px-3 py-2 bg-gray-800 text-gray-300 rounded text-xs hover:text-white"
              >
                Tất cả ngày sắp tới
              </button>
            )}
          </div>
        </div>

        {/* Showtimes Table */}
        <div className="bg-[#1a1a1a] border border-gray-800 rounded overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                <th className="text-left px-6 py-4">Phim</th>
                <th className="text-left px-4 py-4">Cụm rạp & Phòng</th>
                <th className="text-left px-4 py-4">Thời gian chiếu</th>
                <th className="text-right px-4 py-4">Giá cơ bản</th>
                <th className="text-center px-6 py-4">Xóa</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center">
                    <Loader2 size={28} className="animate-spin text-purple-500 mx-auto" />
                  </td>
                </tr>
              ) : showtimes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-16 text-center text-gray-400">
                    Chưa có suất chiếu nào phù hợp. Bấm <strong>"Tự Động Xếp Lịch Chiếu"</strong> phía trên để tạo ngay!
                  </td>
                </tr>
              ) : (
                showtimes.map((st) => (
                  <tr key={st.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                    <td className="px-6 py-3.5 text-white font-medium">
                      {st.movie?.title || st.movie_id}
                    </td>
                    <td className="px-4 py-3.5 text-sm text-gray-300">
                      <div>{st.room?.cinema?.name || '-'}</div>
                      <div className="text-xs text-gray-500">{st.room?.name}</div>
                    </td>
                    <td className="px-4 py-3.5 text-sm text-gray-300">
                      <div className="flex items-center gap-1.5">
                        <Calendar size={13} className="text-purple-400" />
                        {new Date(st.start_time).toLocaleDateString('vi-VN')}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-gray-400 mt-0.5">
                        <Clock size={12} />
                        {new Date(st.start_time).toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        -{' '}
                        {st.end_time
                          ? new Date(st.end_time).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right text-amber-400 font-medium text-sm">
                      {st.price.toLocaleString('vi-VN')}đ
                    </td>
                    <td className="px-6 py-3.5 text-center">
                      <button
                        onClick={() => handleDeleteShowtime(st.id)}
                        className="p-2 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded"
                        title="Xóa suất chiếu"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Single Showtime Modal */}
        {showSingleModal && (
          <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
            <form
              onSubmit={handleCreateSingle}
              className="bg-[#1a1a1a] border border-gray-700 rounded p-6 max-w-md w-full space-y-4"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-bold text-white">Thêm 1 Suất Chiếu Lẻ</h3>
                <button type="button" onClick={() => setShowSingleModal(false)} className="text-gray-400">
                  <X size={20} />
                </button>
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1">Chọn Phim *</label>
                <select
                  required
                  value={singleForm.movie_id}
                  onChange={(e) => setSingleForm((p) => ({ ...p, movie_id: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                >
                  <option value="">-- Chọn phim --</option>
                  {movies.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1">Chọn Rạp *</label>
                <select
                  required
                  value={singleForm.cinema_id}
                  onChange={(e) => setSingleForm((p) => ({ ...p, cinema_id: e.target.value, room_id: '' }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                >
                  <option value="">-- Chọn rạp --</option>
                  {cinemas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1">Chọn Phòng chiếu *</label>
                <select
                  required
                  value={singleForm.room_id}
                  onChange={(e) => setSingleForm((p) => ({ ...p, room_id: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                >
                  <option value="">-- Chọn phòng --</option>
                  {(selectedCinemaForModal?.rooms || []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.seat_count} ghế)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Thời gian bắt đầu *</label>
                  <input
                    type="datetime-local"
                    required
                    value={singleForm.start_time}
                    onChange={(e) => setSingleForm((p) => ({ ...p, start_time: e.target.value }))}
                    className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Giá vé (VNĐ) *</label>
                  <input
                    type="number"
                    required
                    value={singleForm.price}
                    onChange={(e) => setSingleForm((p) => ({ ...p, price: Number(e.target.value) }))}
                    className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSingleModal(false)}
                  className="px-4 py-2 bg-gray-800 text-white rounded text-sm"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isCreatingSingle}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded text-sm font-medium"
                >
                  {isCreatingSingle ? 'Đang lưu...' : 'Tạo suất chiếu'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}

export default ShowtimesPage;
