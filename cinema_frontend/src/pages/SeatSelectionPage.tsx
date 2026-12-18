import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { MainLayout } from '../components/layouts';
import { showtimeService, type Showtime } from '../services/showtimeService';
import type { SeatWithStatus } from '../types/cinema';

export default function SeatSelectionPage() {
  const { showtimeId } = useParams<{ showtimeId: string }>();
  const navigate = useNavigate();

  const [showtime, setShowtime] = useState<Showtime | null>(null);
  const [seats, setSeats] = useState<SeatWithStatus[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    if (!showtimeId) return;
    try {
      setIsLoading(true);
      setError(null);
      const [st, seatList] = await Promise.all([
        showtimeService.getShowtime(showtimeId),
        showtimeService.getShowtimeSeats(showtimeId),
      ]);
      setShowtime(st);
      setSeats(seatList);
      // Remove any selected seat that got booked
      const bookedSet = new Set(seatList.filter((s) => s.status === 'booked').map((s) => s.id));
      setSelectedIds((prev) => new Set([...prev].filter((id) => !bookedSet.has(id))));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải sơ đồ ghế');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [showtimeId]);

  const seatsByRow = useMemo(() => {
    const grouped = new Map<string, SeatWithStatus[]>();
    seats.forEach((s) => {
      if (!grouped.has(s.row)) grouped.set(s.row, []);
      grouped.get(s.row)!.push(s);
    });
    grouped.forEach((arr) => arr.sort((a, b) => a.number - b.number));
    return Array.from(grouped.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [seats]);

  const getSeatPrice = (seat: SeatWithStatus) => {
    const base = showtime?.price || 75000;
    return seat.seat_type === 'VIP' ? Math.round(base * 1.25) : base;
  };

  const toggleSeat = (seat: SeatWithStatus) => {
    if (!seat.is_active || seat.status === 'booked') return;

    const next = new Set(selectedIds);
    // Pair selection for COUPLE seats
    if (seat.seat_type === 'COUPLE') {
      const partnerNum = seat.number % 2 === 1 ? seat.number + 1 : seat.number - 1;
      const partner = seats.find(
        (s) => s.row === seat.row && s.number === partnerNum && s.is_active && s.status === 'available'
      );
      if (next.has(seat.id)) {
        next.delete(seat.id);
        if (partner) next.delete(partner.id);
      } else {
        if (next.size >= 8) return;
        next.add(seat.id);
        if (partner) next.add(partner.id);
      }
    } else {
      if (next.has(seat.id)) {
        next.delete(seat.id);
      } else {
        if (next.size >= 8) return;
        next.add(seat.id);
      }
    }
    setSelectedIds(next);
  };

  const selectedSeats = useMemo(
    () =>
      seats
        .filter((s) => selectedIds.has(s.id))
        .sort((a, b) => a.row.localeCompare(b.row) || a.number - b.number),
    [seats, selectedIds]
  );

  const totalPrice = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + getSeatPrice(s), 0),
    [selectedSeats, showtime]
  );

  const handleProceed = () => {
    if (!showtime || selectedSeats.length === 0) return;
    navigate('/booking/payment', {
      state: {
        showtime,
        selectedSeats: selectedSeats.map((s) => ({
          id: s.id,
          row: s.row,
          number: s.number,
          seat_type: s.seat_type,
          price: getSeatPrice(s),
        })),
        totalPrice,
      },
    });
  };

  if (isLoading) {
    return (
      <MainLayout>
        <div className="min-h-[75vh] flex items-center justify-center">
          <Loader2 className="animate-spin text-amber-500" size={38} />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="max-w-6xl mx-auto px-4 py-8 text-white">
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 text-gray-400 hover:text-white text-sm"
          >
            <ArrowLeft size={16} /> Quay lại chọn suất
          </button>
          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white bg-gray-800 px-3 py-1.5 rounded"
          >
            <RefreshCw size={13} /> Làm mới ghế
          </button>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-500/15 border border-red-500/40 rounded text-red-300 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Seat Map */}
          <div className="lg:col-span-2 bg-[#16181d] border border-gray-800 rounded p-6">
            {/* Screen Curve */}
            <div className="mb-10 text-center">
              <div className="w-4/5 h-2 mx-auto bg-gradient-to-r from-transparent via-amber-400 to-transparent rounded shadow-[0_6px_25px_rgba(251,191,36,0.5)]" />
              <p className="text-xs uppercase tracking-[0.25em] text-gray-400 mt-3">Màn Hình Chiếu</p>
            </div>

            {/* Rows */}
            <div className="space-y-2.5 overflow-x-auto pb-4">
              {seatsByRow.map(([rowLabel, rowSeats]) => (
                <div key={rowLabel} className="flex items-center justify-center gap-2 min-w-max">
                  <span className="w-6 text-xs font-bold text-gray-500 text-center">{rowLabel}</span>
                  <div className="flex items-center gap-1.5">
                    {rowSeats.map((seat) => {
                      const isBooked = seat.status === 'booked' || !seat.is_active;
                      const isSelected = selectedIds.has(seat.id);
                      let colorClass = 'bg-gray-700 hover:bg-gray-600 text-gray-200 border-gray-600';
                      if (seat.seat_type === 'VIP') {
                        colorClass = 'bg-amber-900/50 hover:bg-amber-800/70 text-amber-200 border-amber-500/50';
                      } else if (seat.seat_type === 'COUPLE') {
                        colorClass = 'bg-pink-900/50 hover:bg-pink-800/70 text-pink-200 border-pink-500/50';
                      }
                      if (isSelected) {
                        colorClass = 'bg-emerald-500 text-black font-bold border-emerald-400 scale-105 shadow-md';
                      }
                      if (isBooked) {
                        colorClass = 'bg-gray-800/60 text-gray-600 border-gray-800 cursor-not-allowed';
                      }

                      return (
                        <button
                          key={seat.id}
                          type="button"
                          disabled={isBooked}
                          onClick={() => toggleSeat(seat)}
                          className={`h-8 ${
                            seat.seat_type === 'COUPLE' ? 'w-10' : 'w-8'
                          } rounded-t text-[11px] border transition-all ${colorClass}`}
                          title={`${seat.row}${seat.number} - ${seat.seat_type}`}
                        >
                          {seat.row}
                          {seat.number}
                        </button>
                      );
                    })}
                  </div>
                  <span className="w-6 text-xs font-bold text-gray-500 text-center">{rowLabel}</span>
                </div>
              ))}
            </div>

            {/* Legend */}
            <div className="mt-8 pt-5 border-t border-gray-800 flex flex-wrap justify-center gap-5 text-xs text-gray-400">
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded bg-gray-700 border border-gray-600 inline-block" /> Ghế Thường
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded bg-amber-900/60 border border-amber-500/50 inline-block" /> Ghế VIP (+25%)
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded bg-pink-900/60 border border-pink-500/50 inline-block" /> Ghế Couple
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded bg-emerald-500 inline-block" /> Đang chọn
              </div>
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded bg-gray-800 border border-gray-700 inline-block" /> Đã đặt
              </div>
            </div>
          </div>

          {/* Summary Card */}
          <div className="bg-[#16181d] border border-gray-800 rounded p-6 h-fit space-y-5">
            {showtime?.movie && (
              <div className="flex gap-4">
                {showtime.movie.poster_url && (
                  <img
                    src={showtime.movie.poster_url}
                    alt={showtime.movie.title}
                    className="w-20 h-28 object-cover rounded"
                  />
                )}
                <div>
                  <h2 className="font-bold text-lg text-white leading-snug">{showtime.movie.title}</h2>
                  <p className="text-sm text-gray-400 mt-1">{showtime.room?.cinema?.name}</p>
                  <p className="text-xs text-gray-500">{showtime.room?.name}</p>
                  <p className="text-xs text-amber-400 mt-2 font-medium">
                    {new Date(showtime.start_time).toLocaleString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    })}
                  </p>
                </div>
              </div>
            )}

            <div className="border-t border-gray-800 pt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-400">Ghế đã chọn ({selectedSeats.length}):</span>
                <span className="text-white font-semibold">
                  {selectedSeats.length > 0
                    ? selectedSeats.map((s) => `${s.row}${s.number}`).join(', ')
                    : 'Chưa chọn'}
                </span>
              </div>
              <div className="flex justify-between text-base pt-2 border-t border-gray-800">
                <span className="text-gray-300 font-medium">Tạm tính:</span>
                <span className="text-amber-400 font-bold text-xl">
                  {totalPrice.toLocaleString('vi-VN')}đ
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={selectedSeats.length === 0}
              onClick={handleProceed}
              className="w-full py-3.5 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-black font-bold transition-all cursor-pointer"
            >
              Tiếp Tục Thanh Toán
            </button>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
