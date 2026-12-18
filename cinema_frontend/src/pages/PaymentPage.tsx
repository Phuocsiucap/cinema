import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CreditCard, Loader2, Tag, Wallet, X } from 'lucide-react';
import { MainLayout } from '../components/layouts';
import { useAuth } from '../contexts/AuthContext';
import { createBooking } from '../services/bookingService';
import { promotionService } from '../services';
import type { Showtime } from '../services/showtimeService';

interface PaymentState {
  showtime: Showtime;
  selectedSeats: {
    id: string;
    row: string;
    number: number;
    seat_type: 'STANDARD' | 'VIP' | 'COUPLE';
    price: number;
  }[];
  totalPrice: number;
}

type PaymentMethodId = 'MOMO' | 'VNPAY' | 'CREDIT_CARD' | 'CASH';

const PAYMENT_METHODS: { id: PaymentMethodId; label: string; desc: string }[] = [
  { id: 'MOMO', label: 'Ví điện tử MoMo', desc: 'Xác nhận vé & xuất mã QR tức thì' },
  { id: 'VNPAY', label: 'VNPay QR / Ngân hàng', desc: 'Quét QR thanh toán nội địa nhanh chóng' },
  { id: 'CREDIT_CARD', label: 'Thẻ Quốc Tế (Visa / Master)', desc: 'Thanh toán trực tuyến an toàn' },
  { id: 'CASH', label: 'Thanh toán Demo Nhanh', desc: 'Dành cho kiểm thử đặt vé 1 chạm' },
];

export default function PaymentPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const state = location.state as PaymentState | null;

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('MOMO');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Promotion
  const [promoCode, setPromoCode] = useState('');
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    title?: string;
    discount_amount: number;
    final_amount: number;
  } | null>(null);

  useEffect(() => {
    if (!state?.showtime || !state?.selectedSeats?.length) {
      navigate('/');
    }
  }, [state, navigate]);

  if (!state?.showtime) return null;

  const { showtime, selectedSeats, totalPrice } = state;
  const finalAmount = appliedPromo ? appliedPromo.final_amount : totalPrice;

  const handleApplyPromo = async () => {
    if (!promoCode.trim()) return;
    setIsValidatingPromo(true);
    setPromoError(null);
    try {
      const res = await promotionService.validatePromotionCode(
        promoCode.trim().toUpperCase(),
        totalPrice
      );
      if (res.valid) {
        setAppliedPromo({
          code: res.promotion.code,
          title: res.promotion.title,
          discount_amount: res.discount_amount,
          final_amount: res.final_amount,
        });
      }
    } catch (err: any) {
      setPromoError(err?.message || 'Mã giảm giá không hợp lệ');
    } finally {
      setIsValidatingPromo(false);
    }
  };

  const handleCheckout = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    setIsProcessing(true);
    setError(null);
    try {
      const seatIds = selectedSeats.map((s) => s.id);
      const res = await createBooking(
        showtime.id,
        seatIds,
        appliedPromo?.code,
        paymentMethod,
        true
      );
      if (!res.success) {
        setError(res.message || 'Đặt vé thất bại');
        return;
      }
      navigate('/my-tickets', {
        state: {
          success: true,
          message: 'Đặt vé thành công! Mã QR vé điện tử của bạn đã sẵn sàng.',
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ghế có thể vừa được người khác đặt. Vui lòng thử lại.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <MainLayout>
      <div className="max-w-5xl mx-auto px-4 py-8 text-white">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-gray-400 hover:text-white text-sm mb-6"
        >
          <ArrowLeft size={16} /> Quay lại chọn ghế
        </button>

        <h1 className="text-3xl font-bold mb-6">Xác Nhận & Thanh Toán Vé</h1>

        {error && (
          <div className="mb-6 p-4 bg-red-500/15 border border-red-500/40 rounded text-red-300 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Payment Methods & Promo */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-[#16181d] border border-gray-800 rounded p-6 space-y-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Wallet size={20} className="text-amber-400" /> Phương Thức Thanh Toán
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PAYMENT_METHODS.map((pm) => {
                  const active = paymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`p-4 rounded border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-amber-500/15 border-amber-500 text-white'
                          : 'bg-[#0d1117] border-gray-800 text-gray-300 hover:border-gray-700'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold text-sm">
                        <span>{pm.label}</span>
                        {active && <CheckCircle2 size={17} className="text-amber-400" />}
                      </div>
                      <p className="text-xs text-gray-400 mt-1">{pm.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Promo Code */}
            <div className="bg-[#16181d] border border-gray-800 rounded p-6 space-y-3">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Tag size={19} className="text-emerald-400" /> Mã Giảm Giá (Tùy chọn)
              </h2>

              {appliedPromo ? (
                <div className="flex items-center justify-between p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded text-sm">
                  <div>
                    <span className="font-bold text-emerald-400">{appliedPromo.code}</span>
                    {appliedPromo.title && <span className="text-gray-300 ml-2">— {appliedPromo.title}</span>}
                    <p className="text-xs text-emerald-300 mt-0.5">
                      Đã giảm {appliedPromo.discount_amount.toLocaleString('vi-VN')}đ
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setAppliedPromo(null);
                      setPromoCode('');
                    }}
                    className="text-gray-400 hover:text-white"
                  >
                    <X size={18} />
                  </button>
                </div>
              ) : (
                <div className="flex gap-3">
                  <input
                    type="text"
                    placeholder="Nhập mã khuyến mãi..."
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    className="flex-1 px-4 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm uppercase"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    disabled={isValidatingPromo || !promoCode.trim()}
                    className="px-5 py-2.5 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-white rounded text-sm font-medium"
                  >
                    {isValidatingPromo ? 'Đang kiểm tra...' : 'Áp dụng'}
                  </button>
                </div>
              )}

              {promoError && <p className="text-xs text-red-400">{promoError}</p>}
            </div>
          </div>

          {/* Order Summary */}
          <div className="bg-[#16181d] border border-gray-800 rounded p-6 h-fit space-y-5">
            <h2 className="text-lg font-bold border-b border-gray-800 pb-3">Thông Tin Vé Đặt</h2>

            <div className="space-y-2 text-sm">
              <p className="text-white font-bold text-base">{showtime.movie?.title}</p>
              <p className="text-gray-400">{showtime.room?.cinema?.name}</p>
              <p className="text-gray-400">{showtime.room?.name}</p>
              <p className="text-amber-400 font-medium">
                {new Date(showtime.start_time).toLocaleString('vi-VN', {
                  weekday: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                })}
              </p>
            </div>

            <div className="border-t border-gray-800 pt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-400">Ghế ({selectedSeats.length}):</span>
                <span className="text-white font-medium">
                  {selectedSeats.map((s) => `${s.row}${s.number}`).join(', ')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Tạm tính:</span>
                <span>{totalPrice.toLocaleString('vi-VN')}đ</span>
              </div>
              {appliedPromo && (
                <div className="flex justify-between text-emerald-400">
                  <span>Giảm giá:</span>
                  <span>-{appliedPromo.discount_amount.toLocaleString('vi-VN')}đ</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-bold pt-2 border-t border-gray-800">
                <span>Tổng thanh toán:</span>
                <span className="text-amber-400">{finalAmount.toLocaleString('vi-VN')}đ</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCheckout}
              disabled={isProcessing}
              className="w-full py-3.5 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Đang xuất vé...
                </>
              ) : (
                <>
                  <CreditCard size={18} />
                  Thanh Toán & Nhận Vé QR
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
