import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  CloudDownload,
  ExternalLink,
  KeyRound,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { AdminLayout } from '../../components/layouts';
import { ConfirmModal } from '../../components/ui';
import { movieService } from '../../services';
import type {
  CrawlResultResponse,
  CrawlSourceId,
  Movie,
  MovieFilters,
  MovieStatus,
  MovieUpdate,
} from '../../types/movie';
import { GENRE_OPTIONS, STATUS_OPTIONS } from '../../types/movie';

const DEFAULT_SOURCES = [
  {
    id: 'kkphim' as CrawlSourceId,
    name: 'KKPhim (PhimAPI - Mặc định, Không cần API Key)',
    requires_key: false,
    categories: [
      { value: 'phim-chieu-rap', label: 'Phim Chiếu Rạp' },
      { value: 'phim-le', label: 'Phim Lẻ Mới' },
      { value: 'hoat-hinh', label: 'Phim Hoạt Hình' },
      { value: 'phim-moi-cap-nhat', label: 'Mới Cập Nhật' },
    ],
  },
  {
    id: 'ophim' as CrawlSourceId,
    name: 'OPhim (API Công khai - Không cần API Key)',
    requires_key: false,
    categories: [
      { value: 'phim-chieu-rap', label: 'Phim Chiếu Rạp' },
      { value: 'phim-le', label: 'Phim Lẻ' },
      { value: 'hoat-hinh', label: 'Phim Hoạt Hình' },
      { value: 'phim-moi-cap-nhat', label: 'Mới Cập Nhật' },
    ],
  },
  {
    id: 'tmdb' as CrawlSourceId,
    name: 'TMDB (The Movie Database - Quốc tế)',
    requires_key: true,
    categories: [
      { value: 'now_playing', label: 'Đang Chiếu Rạp (Now Playing)' },
      { value: 'upcoming', label: 'Sắp Chiếu (Upcoming)' },
      { value: 'popular', label: 'Phổ Biến (Popular)' },
      { value: 'top_rated', label: 'Đánh Giá Cao (Top Rated)' },
    ],
  },
];

export function MoviesPage() {
  const queryClient = useQueryClient();

  // Crawl Panel State
  const [crawlSource, setCrawlSource] = useState<CrawlSourceId>('kkphim');
  const [crawlCategory, setCrawlCategory] = useState('phim-chieu-rap');
  const [crawlPage, setCrawlPage] = useState(1);
  const [crawlLimit, setCrawlLimit] = useState(10);
  const [crawlKeyword, setCrawlKeyword] = useState('');
  const [crawlStatus, setCrawlStatus] = useState<MovieStatus | ''>('now_showing');
  const [tmdbApiKey, setTmdbApiKey] = useState(() => localStorage.getItem('tmdb_api_key') || '');
  const [isCrawling, setIsCrawling] = useState(false);
  const [crawlResult, setCrawlResult] = useState<CrawlResultResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Filters State
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<MovieStatus | ''>('');
  const [genreFilter, setGenreFilter] = useState('');
  const [page, setPage] = useState(1);
  const size = 20;

  // Edit & Delete Modals
  const [editingMovie, setEditingMovie] = useState<Movie | null>(null);
  const [editForm, setEditForm] = useState<MovieUpdate>({});
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [deleteModal, setDeleteModal] = useState<{ open: boolean; movie: Movie | null }>({
    open: false,
    movie: null,
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter, genreFilter]);

  const { data: sourcesMeta } = useQuery({
    queryKey: ['crawl_sources'],
    queryFn: () => movieService.getCrawlSources(),
    staleTime: 300_000,
  });

  const sources = sourcesMeta?.sources || DEFAULT_SOURCES;
  const activeSourceObj = sources.find((s) => s.id === crawlSource) || DEFAULT_SOURCES[0];

  useEffect(() => {
    if (!activeSourceObj.categories.some((c) => c.value === crawlCategory)) {
      setCrawlCategory(activeSourceObj.categories[0]?.value || '');
    }
  }, [crawlSource, activeSourceObj, crawlCategory]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin_movies', { page, size, debouncedSearch, statusFilter, genreFilter }],
    queryFn: async () => {
      const filters: MovieFilters = {
        page,
        size,
        search: debouncedSearch.trim() || undefined,
        status: statusFilter || undefined,
        genre: genreFilter || undefined,
      };
      return movieService.getMovies(filters);
    },
  });

  const movies = data?.items || [];
  const totalCount = data?.total_count || 0;
  const totalPages = Math.ceil(totalCount / size);

  const handleManualCrawl = async () => {
    setError(null);
    setCrawlResult(null);

    if (crawlSource === 'tmdb' && !sourcesMeta?.tmdb_key_configured && !tmdbApiKey.trim()) {
      setError('Vui lòng nhập TMDB API Key (hoặc chuyển sang nguồn KKPhim/OPhim miễn phí không cần Key).');
      return;
    }

    if (tmdbApiKey.trim()) {
      localStorage.setItem('tmdb_api_key', tmdbApiKey.trim());
    }

    setIsCrawling(true);
    try {
      const res = await movieService.crawlMovies({
        source: crawlSource,
        category: crawlCategory,
        page: crawlPage,
        limit: crawlLimit,
        keyword: crawlKeyword.trim() || undefined,
        target_status: crawlStatus || undefined,
        tmdb_api_key: crawlSource === 'tmdb' && tmdbApiKey.trim() ? tmdbApiKey.trim() : undefined,
      });
      setCrawlResult(res);
      queryClient.invalidateQueries({ queryKey: ['admin_movies'] });
      queryClient.invalidateQueries({ queryKey: ['movies'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Crawl dữ liệu thất bại');
    } finally {
      setIsCrawling(false);
    }
  };

  const handleQuickStatusChange = async (movie: Movie, newStatus: MovieStatus) => {
    try {
      await movieService.updateMovie(movie.id, { status: newStatus });
      queryClient.invalidateQueries({ queryKey: ['admin_movies'] });
      queryClient.invalidateQueries({ queryKey: ['movies'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi trạng thái phim');
    }
  };

  const openEditModal = (movie: Movie) => {
    setEditingMovie(movie);
    setEditForm({
      title: movie.title,
      genre: movie.genre,
      duration_minutes: movie.duration_minutes,
      imdb_rating: movie.imdb_rating,
      trailer_url: movie.trailer_url || '',
      poster_url: movie.poster_url || '',
      background_url: movie.background_url || '',
      synopsis: movie.synopsis,
      status: movie.status,
    });
  };

  const handleSaveEdit = async () => {
    if (!editingMovie) return;
    setIsSavingEdit(true);
    try {
      await movieService.updateMovie(editingMovie.id, editForm);
      setEditingMovie(null);
      queryClient.invalidateQueries({ queryKey: ['admin_movies'] });
      queryClient.invalidateQueries({ queryKey: ['movies'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu chỉnh sửa phim');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteModal.movie) return;
    try {
      setError(null);
      await movieService.deleteMovie(deleteModal.movie.id);
      queryClient.invalidateQueries({ queryKey: ['admin_movies'] });
      queryClient.invalidateQueries({ queryKey: ['movies'] });
      setDeleteModal({ open: false, movie: null });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa phim');
      setDeleteModal({ open: false, movie: null });
    }
  };

  return (
    <AdminLayout>
      <div className="p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">Quản Lý Phim & Crawl Tự Động</h1>
            <p className="text-gray-400 mt-1">
              Thay thế nhập tay bằng cơ chế bấm nút Crawl trực tiếp từ KKPhim, OPhim hoặc TMDB.
            </p>
          </div>
          <div className="text-sm text-gray-400 bg-[#1a1a1a] px-4 py-2 rounded border border-gray-800">
            Tổng kho phim: <span className="text-white font-bold">{totalCount}</span> phim
          </div>
        </div>

        {/* MANUAL CRAWL CONTROL PANEL */}
        <div className="bg-gradient-to-br from-[#1b2230] to-[#141821] rounded p-6 border border-blue-500/30 shadow-xl">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="p-2 bg-blue-600/20 rounded text-blue-400">
              <Sparkles size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Bảng Điều Khiển Crawl Phim (Bấm Thủ Công)</h2>
              <p className="text-xs text-gray-400">
                Tự động lấy tên phim, nội dung, poster, ảnh nền ngang, thời lượng, đạo diễn, diễn viên & trailer YouTube.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Source */}
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-gray-300 mb-1.5">Nguồn dữ liệu Crawl</label>
              <select
                value={crawlSource}
                onChange={(e) => setCrawlSource(e.target.value as CrawlSourceId)}
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm focus:outline-none focus:border-blue-500"
              >
                {sources.map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Category */}
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1.5">Danh mục phim</label>
              <select
                value={crawlCategory}
                onChange={(e) => setCrawlCategory(e.target.value)}
                disabled={Boolean(crawlKeyword.trim())}
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50"
              >
                {activeSourceObj.categories.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Page & Limit */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-gray-300 mb-1.5">Trang</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={crawlPage}
                  onChange={(e) => setCrawlPage(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-300 mb-1.5">Số lượng</label>
                <select
                  value={crawlLimit}
                  onChange={(e) => setCrawlLimit(Number(e.target.value))}
                  className="w-full px-2.5 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm focus:outline-none focus:border-blue-500"
                >
                  {[5, 10, 15, 20, 30].map((n) => (
                    <option key={n} value={n}>
                      {n} phim
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Status assignment */}
            <div>
              <label className="block text-xs font-medium text-gray-300 mb-1.5">Trạng thái sau Crawl</label>
              <select
                value={crawlStatus}
                onChange={(e) => setCrawlStatus(e.target.value as MovieStatus | '')}
                className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm focus:outline-none focus:border-blue-500"
              >
                <option value="now_showing">Đang chiếu (Now Showing)</option>
                <option value="upcoming">Sắp chiếu (Upcoming)</option>
                <option value="">Tự động theo nguồn</option>
              </select>
            </div>
          </div>

          {/* Second Row: Keyword/Slug + Optional TMDB Key + Manual Crawl Trigger Button */}
          <div className="mt-4 flex flex-col md:flex-row gap-4 items-end">
            <div className="flex-1 w-full">
              <label className="block text-xs font-medium text-gray-300 mb-1.5">
                Từ khóa tìm kiếm hoặc Slug phim cụ thể (Bỏ trống nếu muốn crawl theo danh mục trên)
              </label>
              <input
                type="text"
                placeholder="VD: avengers, lat mat, spider-man, hoặc dán slug phim..."
                value={crawlKeyword}
                onChange={(e) => setCrawlKeyword(e.target.value)}
                className="w-full px-4 py-2.5 bg-[#0d1117] border border-gray-700 rounded text-white text-sm placeholder-gray-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            {crawlSource === 'tmdb' && (
              <div className="w-full md:w-72">
                <label className="block text-xs font-medium text-amber-300 mb-1.5 flex items-center gap-1">
                  <KeyRound size={12} /> TMDB API Key / Bearer Token
                </label>
                <input
                  type="password"
                  placeholder={sourcesMeta?.tmdb_key_configured ? 'Đã cấu hình sẵn trong .env' : 'Nhập TMDB Key...'}
                  value={tmdbApiKey}
                  onChange={(e) => setTmdbApiKey(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#0d1117] border border-amber-500/40 rounded text-white text-sm placeholder-gray-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            )}

            <button
              type="button"
              onClick={handleManualCrawl}
              disabled={isCrawling}
              className="w-full md:w-auto flex items-center justify-center gap-2.5 px-7 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-semibold rounded transition-all shadow-lg shadow-blue-600/25 shrink-0 cursor-pointer"
            >
              {isCrawling ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Đang Crawl dữ liệu...
                </>
              ) : (
                <>
                  <CloudDownload size={18} />
                  Bấm Crawl Phim Ngay
                </>
              )}
            </button>
          </div>

          {/* Crawl Result Summary */}
          {crawlResult && (
            <div className="mt-4 p-4 bg-green-500/10 border border-green-500/30 rounded text-sm text-green-300 flex flex-col gap-1">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 size={18} className="text-green-400" />
                <span>
                  Hoàn tất Crawl từ nguồn <strong className="uppercase">{crawlResult.source}</strong>: Thêm mới{' '}
                  <strong>{crawlResult.created_count}</strong> phim, cập nhật{' '}
                  <strong>{crawlResult.updated_count}</strong> phim!
                </span>
              </div>
              {crawlResult.errors.length > 0 && (
                <p className="text-xs text-yellow-400 mt-1">
                  Lưu ý ({crawlResult.errors.length}): {crawlResult.errors.slice(0, 2).join('; ')}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Error Alert */}
        {error && (
          <div className="bg-red-500/15 border border-red-500/40 rounded p-4 text-red-300 text-sm flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-red-400 hover:text-white">
              <X size={16} />
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="bg-[#1a1a1a] rounded p-4 border border-gray-800 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
            <input
              type="text"
              placeholder="Tìm tên phim hoặc đạo diễn..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <select
            value={genreFilter}
            onChange={(e) => setGenreFilter(e.target.value)}
            className="px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm focus:outline-none focus:border-blue-500"
          >
            <option value="">Tất cả thể loại</option>
            {GENRE_OPTIONS.map((genre) => (
              <option key={genre} value={genre}>
                {genre}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as MovieStatus | '')}
            className="px-3.5 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm focus:outline-none focus:border-blue-500"
          >
            <option value="">Tất cả trạng thái</option>
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Movies Table */}
        <div className="bg-[#1a1a1a] rounded border border-gray-800 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                <th className="text-left px-6 py-4">Phim</th>
                <th className="text-left px-4 py-4">Thể loại</th>
                <th className="text-center px-4 py-4">Thời lượng</th>
                <th className="text-center px-4 py-4">Điểm</th>
                <th className="text-left px-4 py-4">Trạng thái</th>
                <th className="text-center px-6 py-4">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center">
                    <RefreshCw size={28} className="animate-spin text-blue-500 mx-auto" />
                  </td>
                </tr>
              ) : movies.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-gray-400">
                    Kho phim đang trống. Hãy chọn nguồn phía trên và bấm <strong>"Bấm Crawl Phim Ngay"</strong>!
                  </td>
                </tr>
              ) : (
                movies.map((movie) => (
                  <tr key={movie.id} className="border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors">
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        {movie.poster_url ? (
                          <img
                            src={movie.poster_url}
                            alt={movie.title}
                            className="w-11 h-16 object-cover rounded shadow"
                          />
                        ) : (
                          <div className="w-11 h-16 bg-gray-800 rounded flex items-center justify-center text-gray-500 text-xs">
                            No img
                          </div>
                        )}
                        <div>
                          <div className="text-white font-medium line-clamp-1">{movie.title}</div>
                          {movie.director && (
                            <div className="text-xs text-gray-500 line-clamp-1">Đạo diễn: {movie.director}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-sm text-gray-300 max-w-[200px] truncate">{movie.genre}</td>
                    <td className="px-4 py-3.5 text-center text-sm text-gray-300">{movie.duration_minutes}p</td>
                    <td className="px-4 py-3.5 text-center text-sm">
                      {movie.imdb_rating ? (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                          <Star size={13} className="fill-amber-400" /> {movie.imdb_rating}
                        </span>
                      ) : (
                        <span className="text-gray-600">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={movie.status}
                        onChange={(e) => handleQuickStatusChange(movie, e.target.value as MovieStatus)}
                        className={`px-2.5 py-1 rounded text-xs font-medium border bg-[#0d1117] cursor-pointer focus:outline-none ${
                          movie.status === 'now_showing'
                            ? 'text-green-400 border-green-500/40'
                            : movie.status === 'upcoming'
                            ? 'text-yellow-400 border-yellow-500/40'
                            : 'text-gray-400 border-gray-600'
                        }`}
                      >
                        <option value="now_showing">Đang chiếu</option>
                        <option value="upcoming">Sắp chiếu</option>
                        <option value="closed">Ngừng chiếu</option>
                      </select>
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex items-center justify-center gap-1.5">
                        <a
                          href={`/movie/${movie.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 text-gray-400 hover:text-green-400 hover:bg-green-500/10 rounded"
                          title="Xem trang phim"
                        >
                          <ExternalLink size={16} />
                        </a>
                        <button
                          onClick={() => openEditModal(movie)}
                          className="p-2 text-gray-400 hover:text-blue-400 hover:bg-blue-500/10 rounded"
                          title="Sửa nhanh"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => setDeleteModal({ open: true, movie })}
                          className="p-2 text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded"
                          title="Xóa phim"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {totalPages > 1 && (
            <div className="px-6 py-4 border-t border-gray-800 flex items-center justify-between text-sm">
              <span className="text-gray-400">
                Trang <strong className="text-white">{page}</strong> / {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded disabled:opacity-40 hover:bg-gray-700"
                >
                  Trước
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded disabled:opacity-40 hover:bg-gray-700"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Edit Modal */}
      {editingMovie && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
          <div className="bg-[#1a1a1a] border border-gray-700 rounded p-6 max-w-xl w-full space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-white">Chỉnh Sửa Nhanh Phim</h3>
              <button onClick={() => setEditingMovie(null)} className="text-gray-400 hover:text-white">
                <X size={20} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-gray-400 mb-1">Tên phim</label>
                <input
                  type="text"
                  value={editForm.title || ''}
                  onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Thời lượng (phút)</label>
                  <input
                    type="number"
                    value={editForm.duration_minutes || 115}
                    onChange={(e) => setEditForm((p) => ({ ...p, duration_minutes: Number(e.target.value) }))}
                    className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Trạng thái</label>
                  <select
                    value={editForm.status || 'now_showing'}
                    onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value as MovieStatus }))}
                    className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1">Thể loại</label>
                <input
                  type="text"
                  value={editForm.genre || ''}
                  onChange={(e) => setEditForm((p) => ({ ...p, genre: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1">Trailer YouTube URL</label>
                <input
                  type="text"
                  value={editForm.trailer_url || ''}
                  onChange={(e) => setEditForm((p) => ({ ...p, trailer_url: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-gray-400 mb-1">Tóm tắt nội dung</label>
                <textarea
                  rows={4}
                  value={editForm.synopsis || ''}
                  onChange={(e) => setEditForm((p) => ({ ...p, synopsis: e.target.value }))}
                  className="w-full px-3 py-2 bg-[#0d1117] border border-gray-700 rounded text-white text-sm resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setEditingMovie(null)}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded text-sm"
              >
                Hủy
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={isSavingEdit}
                className="flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm font-medium disabled:opacity-50"
              >
                {isSavingEdit && <Loader2 size={15} className="animate-spin" />}
                Lưu thay đổi
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={deleteModal.open}
        title="Xóa phim"
        message={`Bạn có chắc muốn xóa phim "${deleteModal.movie?.title}"?`}
        confirmText="Xóa"
        onConfirm={handleDeleteConfirm}
        onClose={() => setDeleteModal({ open: false, movie: null })}
        confirmVariant="danger"
      />
    </AdminLayout>
  );
}

export default MoviesPage;
