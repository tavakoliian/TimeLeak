import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const DEFAULT_IGNORE_SELECTOR =
  'button, a, input, textarea, select, label, [role="menuitem"], [data-no-drag="true"]';

const DRAG_THRESHOLD_PX = 6;

interface DragCandidate {
  id: string;
  label: string;
  startX: number;
  startY: number;
  started: boolean;
}

export interface UseDragReorderOptions {
  onReorder: (fromId: string, toId: string) => void;
  ignoreInteractiveSelector?: string;
  disabled?: boolean;
}

function positionGhostElement(
  el: HTMLDivElement | null,
  x: number,
  y: number,
  viewportW: number,
  viewportH: number
) {
  if (!el) return;
  const maxX = viewportW - 190;
  const maxY = viewportH - 48;
  const clampedX = Math.max(8, Math.min(maxX, x + 12));
  const clampedY = Math.max(8, Math.min(maxY, y + 12));
  el.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0)`;
}

export function useDragReorder({
  onReorder,
  ignoreInteractiveSelector = DEFAULT_IGNORE_SELECTOR,
  disabled = false,
}: UseDragReorderOptions) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draggingLabel, setDraggingLabel] = useState<string>('');
  const [overId, setOverId] = useState<string | null>(null);

  const ghostRef = useRef<HTMLDivElement | null>(null);
  const candidateRef = useRef<DragCandidate | null>(null);
  const overIdRef = useRef<string | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const viewportRef = useRef<{ w: number; h: number }>({ w: 1280, h: 800 });
  const rafIdRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const cleanupListenersRef = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    if (draggingId && ghostRef.current) {
      positionGhostElement(
        ghostRef.current,
        lastPointerRef.current.x,
        lastPointerRef.current.y,
        viewportRef.current.w,
        viewportRef.current.h
      );
    }
  }, [draggingId]);

  useEffect(() => {
    return () => {
      cleanupListenersRef.current?.();
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
      if (typeof document !== 'undefined') {
        document.body.style.userSelect = '';
      }
    };
  }, []);

  const handleItemPointerDown = useCallback(
    (id: string, label: string, e: React.PointerEvent<HTMLElement>) => {
      if (disabled) return;
      if (!e.isPrimary || e.button !== 0) return;

      const targetEl = e.target instanceof Element ? e.target : null;
      if (
        targetEl &&
        ignoreInteractiveSelector &&
        targetEl.closest(ignoreInteractiveSelector)
      ) {
        return;
      }

      cleanupListenersRef.current?.();

      const startX = e.clientX;
      const startY = e.clientY;
      lastPointerRef.current = { x: startX, y: startY };
      if (typeof window !== 'undefined') {
        viewportRef.current = { w: window.innerWidth, h: window.innerHeight };
      }
      candidateRef.current = {
        id,
        label,
        startX,
        startY,
        started: false,
      };
      overIdRef.current = null;

      const flushFrameUpdate = () => {
        rafIdRef.current = null;
        const candidate = candidateRef.current;
        if (!candidate || !candidate.started) return;

        const { x, y } = lastPointerRef.current;
        positionGhostElement(
          ghostRef.current,
          x,
          y,
          viewportRef.current.w,
          viewportRef.current.h
        );

        const hit = document.elementFromPoint(x, y);
        const targetContainer = hit?.closest('[data-reorder-id]') as HTMLElement | null;
        const nextOverId = targetContainer?.dataset.reorderId ?? null;

        if (nextOverId !== overIdRef.current) {
          overIdRef.current = nextOverId;
          setOverId(nextOverId);
        }
      };

      const handlePointerMove = (moveEvent: PointerEvent) => {
        const candidate = candidateRef.current;
        if (!candidate) return;

        lastPointerRef.current = { x: moveEvent.clientX, y: moveEvent.clientY };

        if (!candidate.started) {
          const distance = Math.hypot(
            moveEvent.clientX - candidate.startX,
            moveEvent.clientY - candidate.startY
          );
          if (distance < DRAG_THRESHOLD_PX) return;

          candidate.started = true;
          document.body.style.userSelect = 'none';
          setDraggingId(candidate.id);
          setDraggingLabel(candidate.label);
        }

        if (rafIdRef.current === null) {
          rafIdRef.current = window.requestAnimationFrame(flushFrameUpdate);
        }
      };

      const finishDrag = (isCancel: boolean) => {
        cleanup();
        const candidate = candidateRef.current;
        const targetId = overIdRef.current;
        candidateRef.current = null;
        overIdRef.current = null;
        document.body.style.userSelect = '';

        if (candidate?.started) {
          suppressClickRef.current = true;
          if (suppressTimerRef.current !== null) {
            window.clearTimeout(suppressTimerRef.current);
          }
          suppressTimerRef.current = window.setTimeout(() => {
            suppressClickRef.current = false;
            suppressTimerRef.current = null;
          }, 0);

          setDraggingId(null);
          setDraggingLabel('');
          setOverId(null);

          if (!isCancel && targetId && targetId !== candidate.id) {
            onReorderRef.current(candidate.id, targetId);
          }
        }
      };

      const handlePointerUp = () => finishDrag(false);
      const handlePointerCancel = () => finishDrag(true);

      const cleanup = () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerCancel);
        if (rafIdRef.current !== null) {
          window.cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
        cleanupListenersRef.current = null;
      };

      cleanupListenersRef.current = cleanup;
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerCancel);
    },
    [disabled, ignoreInteractiveSelector]
  );

  const handleItemClickCapture = useCallback((e: React.MouseEvent<HTMLElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  }, []);

  const getItemProps = useCallback(
    (id: string, label: string) => ({
      'data-reorder-id': id,
      onPointerDown: (e: React.PointerEvent<HTMLElement>) =>
        handleItemPointerDown(id, label, e),
      onClickCapture: handleItemClickCapture,
    }),
    [handleItemClickCapture, handleItemPointerDown]
  );

  return {
    draggingId,
    draggingLabel,
    overId,
    ghostRef,
    handleItemPointerDown,
    handleItemClickCapture,
    getItemProps,
  };
}
