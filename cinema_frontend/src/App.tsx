import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts';
import { ProtectedRoute } from './components/ProtectedRoute';
import {
  AboutPage,
  CinemasPage as PublicCinemasPage,
  ContactPage,
  HomePage,
  LoginPage,
  MovieBookingPage,
  MovieDetailPage,
  MoviesPage as PublicMoviesPage,
  MyTicketsPage,
  PaymentPage,
  PoliciesPage,
  PromotionsPage,
  RegisterPage,
  SeatSelectionPage,
} from './pages';
import {
  AddCinemaPage,
  AddPromotionPage,
  AddRoomsPage,
  AdminDashboardPage,
  CinemasPage as AdminCinemasPage,
  EditCinemaPage,
  EditPromotionPage,
  EditRoomPage,
  EditUserPage,
  ManageTicketsPage,
  MoviesPage as AdminMoviesPage,
  PromotionsPage as AdminPromotionsPage,
  RevenuePage,
  ShowtimesPage,
  UsersPage,
} from './pages/admin';

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/movie/:id" element={<MovieDetailPage />} />
          <Route path="/movies" element={<PublicMoviesPage />} />
          <Route path="/cinemas" element={<PublicCinemasPage />} />
          <Route path="/promotions" element={<PromotionsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/policies" element={<PoliciesPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Customer Booking Routes */}
          <Route path="/booking/:id" element={<ProtectedRoute><MovieBookingPage /></ProtectedRoute>} />
          <Route path="/booking/seats/:showtimeId" element={<ProtectedRoute><SeatSelectionPage /></ProtectedRoute>} />
          <Route path="/booking/payment" element={<ProtectedRoute><PaymentPage /></ProtectedRoute>} />
          <Route path="/my-tickets" element={<ProtectedRoute><MyTicketsPage /></ProtectedRoute>} />

          {/* Admin Routes */}
          <Route path="/admin" element={<ProtectedRoute adminOnly><AdminDashboardPage /></ProtectedRoute>} />
          <Route path="/admin/movies" element={<ProtectedRoute adminOnly><AdminMoviesPage /></ProtectedRoute>} />
          <Route path="/admin/cinemas" element={<ProtectedRoute adminOnly><AdminCinemasPage /></ProtectedRoute>} />
          <Route path="/admin/cinemas/add" element={<ProtectedRoute adminOnly><AddCinemaPage /></ProtectedRoute>} />
          <Route path="/admin/cinemas/:cinemaId/edit" element={<ProtectedRoute adminOnly><EditCinemaPage /></ProtectedRoute>} />
          <Route path="/admin/cinemas/:cinemaId/rooms/add" element={<ProtectedRoute adminOnly><AddRoomsPage /></ProtectedRoute>} />
          <Route path="/admin/cinemas/:cinemaId/rooms/:roomId/edit" element={<ProtectedRoute adminOnly><EditRoomPage /></ProtectedRoute>} />
          <Route path="/admin/showtimes" element={<ProtectedRoute adminOnly><ShowtimesPage /></ProtectedRoute>} />
          <Route path="/admin/tickets" element={<ProtectedRoute adminOnly><ManageTicketsPage /></ProtectedRoute>} />
          <Route path="/admin/promotions" element={<ProtectedRoute adminOnly><AdminPromotionsPage /></ProtectedRoute>} />
          <Route path="/admin/promotions/add" element={<ProtectedRoute adminOnly><AddPromotionPage /></ProtectedRoute>} />
          <Route path="/admin/promotions/edit/:id" element={<ProtectedRoute adminOnly><EditPromotionPage /></ProtectedRoute>} />
          <Route path="/admin/revenue" element={<ProtectedRoute adminOnly><RevenuePage /></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute adminOnly><UsersPage /></ProtectedRoute>} />
          <Route path="/admin/users/edit/:id" element={<ProtectedRoute adminOnly><EditUserPage /></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
