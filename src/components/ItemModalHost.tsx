'use client';

import dynamic from 'next/dynamic';
import { useItemModal } from '@/context/ItemModalContext';

const ItemModal = dynamic(() => import('@/components/ItemModal'), { ssr: false });

/**
 * Renders the lazily loaded global ItemModal when an active item ID is selected.
 * Kept separate from ItemModalContext to avoid circular module dependencies.
 */
export default function ItemModalHost() {
  const { activeId, closeItem } = useItemModal();
  if (!activeId) return null;
  return <ItemModal id={activeId} onClose={closeItem} />;
}
