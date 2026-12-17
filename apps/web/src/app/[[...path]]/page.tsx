import { NarrativeStudio } from '@/containers/narrative-studio';

export default async function AppPage({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params;
  return <NarrativeStudio serverPath={`/${(path ?? []).map(encodeURIComponent).join('/')}`} />;
}
