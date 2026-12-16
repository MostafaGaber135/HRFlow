// Gives every Avatar the person's picture without each screen asking for it: a provider knows who has one and how
// to fetch it, and Avatar shows the initials until then. <AvatarPictures versions={…} load={…}>app</AvatarPictures>
import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

interface PictureSource {
  /** Person id to the version of their picture; people without one are missing. */
  versions: Readonly<Partial<Record<string, string>>>;
  /** The picture as a data URL. */
  load: (personId: string) => Promise<string>;
}

const PicturesContext = createContext<PictureSource>({
  versions: {},
  load: () => Promise.reject(new Error('No picture source')),
});

export function AvatarPictures({
  versions,
  load,
  children,
}: PictureSource & { children: ReactNode }) {
  const source = useMemo(() => ({ versions, load }), [versions, load]);
  return <PicturesContext value={source}>{children}</PicturesContext>;
}

export function useHasPicture(personId: string | undefined): boolean {
  return useContext(PicturesContext).versions[personId ?? ''] !== undefined;
}

/** Covers the initials once loaded. The name stands beside every avatar, so it needs no text of its own. */
export function AvatarPicture({ personId }: { personId: string }) {
  const { versions, load } = useContext(PicturesContext);
  const picture = useQuery({
    queryKey: ['avatars', personId, versions[personId]],
    queryFn: () => load(personId),
    staleTime: Infinity,
  });
  if (!picture.data) return null;
  return (
    <img
      src={picture.data}
      alt=""
      className="absolute inset-0 size-full rounded-full object-cover"
    />
  );
}
