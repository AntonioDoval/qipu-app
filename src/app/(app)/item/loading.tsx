import { PageLoading } from '@/components/shell/PageLoading';

// Shown at once while the server sends this page, so a move never looks stuck.
export default function Loading() {
  return <PageLoading />;
}
