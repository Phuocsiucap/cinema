import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Clock, Star, Ticket } from 'lucide-react';
import type { Movie } from '../../types/movie';

interface HeroSectionProps {
  movies: Movie[];
}

export function HeroSection({ movies }: HeroSectionProps) {
  const navigate = useNavigate();
  const featured = movies.slice(0, 6);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (featured.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % featured.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [featured.length]);

  if (featured.length === 0) {
    return (
      <div className="relative w-full h-[55vh] min-h-[420px] flex items-center justify-center bg-gradient-to-b from-gray-900 to-[#142210]">
        <div className="text-center px-6">
          <h2 className="text-3xl font-bold text-white mb-2">Chào mừng đến với Hệ thống Rạp Phim</h2>
          <p className="text-gray-400">Đăng nhập trang Admin và bấm nút Crawl để cập nhật kho phim chiếu rạp mới nhất.</p>
        </div>
      </div>
    );
  }

  const current = featured[currentIndex % featured.length];
  const heroBg = current.background_url || current.poster_url || '';

  return (
    <div className="relative w-full h-[80vh] min-h-[540px] flex items-end pb-16 overflow-hidden">
      {featured.map((movie, idx) => {
        const bg = movie.background_url || movie.poster_url || '';
        return (
          <div
            key={movie.id}
            className={`absolute inset-0 z-0 bg-cover bg-center transition-opacity duration-700 ${
              idx === currentIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            style={{
              backgroundImage: `linear-gradient(to top, #142210 8%, rgba(20, 34, 16, 0.55) 55%, rgba(0, 0, 0, 0.5) 100%), url('${bg}')`,
            }}
          />
        );
      })}

      {featured.length > 1 && (
        <>
          <button
            onClick={() => setCurrentIndex((prev) => (prev - 1 + featured.length) % featured.length)}
            className="absolute left-6 top-1/2 -translate-y-1/2 z-20 size-11 rounded bg-black/50 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white hover:bg-primary hover:text-black transition-all"
          >
            <ChevronLeft size={22} />
          </button>
          <button
            onClick={() => setCurrentIndex((prev) => (prev + 1) % featured.length)}
            className="absolute right-6 top-1/2 -translate-y-1/2 z-20 size-11 rounded bg-black/50 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white hover:bg-primary hover:text-black transition-all"
          >
            <ChevronRight size={22} />
          </button>
        </>
      )}

      <div className="layout-container w-full z-10 px-16 sm:px-20 max-w-[1280px] mx-auto">
        <div className="max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="px-3 py-1 rounded bg-primary/20 border border-primary/40 text-primary font-semibold uppercase tracking-wider text-xs">
              {current.status === 'now_showing' ? 'Đang Chiếu Rạp' : 'Sắp Khởi Chiếu'}
            </span>
            {current.imdb_rating && (
              <span className="flex items-center gap-1 text-amber-400 font-semibold">
                <Star size={15} className="fill-amber-400" /> {current.imdb_rating}/10
              </span>
            )}
            <span className="flex items-center gap-1 text-gray-300">
              <Clock size={14} /> {current.duration_minutes} phút
            </span>
            <span className="text-gray-300">{current.genre}</span>
          </div>

          <h1 className="text-white text-4xl md:text-6xl font-black leading-tight drop-shadow-lg">
            {current.title}
          </h1>

          <p className="text-gray-200 text-sm md:text-base line-clamp-3 max-w-2xl">
            {current.synopsis}
          </p>

          <div className="flex flex-wrap gap-4 pt-2">
            <button
              onClick={() => navigate(`/booking/${current.id}`)}
              className="flex items-center gap-2 rounded h-12 px-7 bg-primary text-background-dark font-bold hover:brightness-110 transition-all shadow-lg"
            >
              <Ticket size={18} />
              Đặt Vé Ngay
            </button>
            <button
              onClick={() => navigate(`/movie/${current.id}`)}
              className="flex items-center gap-2 rounded h-12 px-7 bg-white/15 backdrop-blur-md border border-white/25 text-white font-semibold hover:bg-white/25 transition-all"
            >
              Chi Tiết & Trailer
            </button>
          </div>
        </div>
      </div>

      {featured.length > 1 && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex gap-2">
          {featured.map((m, idx) => (
            <button
              key={m.id}
              onClick={() => setCurrentIndex(idx)}
              className={`h-1.5 rounded transition-all ${
                idx === currentIndex ? 'w-8 bg-primary' : 'w-3 bg-white/40 hover:bg-white/70'
              }`}
              aria-label={m.title}
            />
          ))}
        </div>
      )}
    </div>
  );
}
