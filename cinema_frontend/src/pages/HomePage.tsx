import { useQuery } from '@tanstack/react-query';
import { MainLayout } from '../components/layouts';
import { HeroSection } from '../components/home/HeroSection';
import { SearchFilterBar } from '../components/home/SearchFilterBar';
import { NowShowingSection } from '../components/home/NowShowingSection';
import { PromoBanner } from '../components/home/PromoBanner';
import { ComingSoonSection } from '../components/home/ComingSoonSection';
import { movieService } from '../services';

export function HomePage() {
  const { data: nowShowingResponse, isLoading: isLoadingNowShowing } = useQuery({
    queryKey: ['movies', 'now_showing'],
    queryFn: () => movieService.getMovies({ size: 20, status: 'now_showing' }),
  });

  const { data: upcomingResponse, isLoading: isLoadingUpcoming } = useQuery({
    queryKey: ['movies', 'upcoming'],
    queryFn: () => movieService.getMovies({ size: 20, status: 'upcoming' }),
  });

  const loading = isLoadingNowShowing || isLoadingUpcoming;
  const nowShowingMovies = nowShowingResponse?.items || [];
  const upcomingMovies = upcomingResponse?.items || [];
  const heroMovies = nowShowingMovies.length > 0 ? nowShowingMovies : upcomingMovies;

  if (loading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-14 w-14 border-4 border-primary border-t-transparent"></div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <HeroSection movies={heroMovies} />
      <SearchFilterBar />

      <main className="flex-1 layout-container max-w-[1280px] mx-auto w-full px-6 py-12 flex flex-col gap-16">
        <NowShowingSection movies={nowShowingMovies} />
        <PromoBanner />
        <ComingSoonSection movies={upcomingMovies} />
      </main>
    </MainLayout>
  );
}

export default HomePage;
