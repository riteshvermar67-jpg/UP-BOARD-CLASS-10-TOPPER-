import { useCallback, useEffect, useRef } from 'react';

const REQUIRED_TAPS = 5;
const TAP_WINDOW_MS = 4500;
const LONG_PRESS_MS = 3000;
const MOVE_CANCEL_PX = 18;

interface UseSecretAdminTriggerOptions {
  enabled: boolean;
  onTrigger: () => void;
}

export function useSecretAdminTrigger({
  enabled,
  onTrigger,
}: UseSecretAdminTriggerOptions) {
  const tapTimestampsRef = useRef<number[]>([]);
  const lastTapTimeRef = useRef<number>(0);
  const longPressTimerRef = useRef<number | null>(null);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef<boolean>(false);
  const onTriggerRef = useRef(onTrigger);
  const enabledRef = useRef(enabled);

  onTriggerRef.current = onTrigger;
  enabledRef.current = enabled;

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    startPointRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      clearLongPress();
    };
  }, [clearLongPress]);

  const fireTrigger = useCallback(() => {
    if (!enabledRef.current) return;
    tapTimestampsRef.current = [];
    clearLongPress();

    // Dismiss any open mobile keyboard so the Admin Gmail modal opens cleanly on top
    try {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    } catch {
      // ignore blur issues
    }

    try {
      navigator.vibrate?.(40);
    } catch {
      // ignore unsupported vibrate API
    }

    onTriggerRef.current();
  }, [clearLongPress]);

  const registerTap = useCallback((): boolean => {
    if (!enabledRef.current) return false;
    const now = Date.now();
    // Ignore duplicate synthetic event emitted from the exact same physical tap
    if (now - lastTapTimeRef.current < 40) return false;
    lastTapTimeRef.current = now;

    const recent = tapTimestampsRef.current.filter((ts) => now - ts < TAP_WINDOW_MS);
    recent.push(now);
    if (recent.length >= REQUIRED_TAPS) {
      fireTrigger();
      return true;
    }
    tapTimestampsRef.current = recent;
    return false;
  }, [fireTrigger]);

  const startLongPress = useCallback(
    (clientX: number, clientY: number) => {
      if (!enabledRef.current) return;
      clearLongPress();
      longPressFiredRef.current = false;
      startPointRef.current = { x: clientX, y: clientY };
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        longPressFiredRef.current = true;
        fireTrigger();
      }, LONG_PRESS_MS);
    },
    [clearLongPress, fireTrigger]
  );

  const checkMoveCancel = useCallback(
    (clientX: number, clientY: number) => {
      const start = startPointRef.current;
      if (!start || longPressTimerRef.current === null) return;
      const dx = clientX - start.x;
      const dy = clientY - start.y;
      if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
        clearLongPress();
      }
    },
    [clearLongPress]
  );

  const getLogoTriggerProps = useCallback(
    (onSingleTap?: () => void) => ({
      'data-secret-admin-trigger': 'true' as const,
      onPointerDown: (e: React.PointerEvent) => {
        startLongPress(e.clientX, e.clientY);
      },
      onPointerMove: (e: React.PointerEvent) => {
        checkMoveCancel(e.clientX, e.clientY);
      },
      onPointerUp: () => {
        clearLongPress();
      },
      onPointerCancel: () => {
        clearLongPress();
      },
      onPointerLeave: () => {
        clearLongPress();
      },
      onContextMenu: (e: React.MouseEvent) => {
        if (enabledRef.current) {
          e.preventDefault();
        }
      },
      onClick: (e: React.MouseEvent) => {
        if (longPressFiredRef.current) {
          longPressFiredRef.current = false;
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        const triggered = registerTap();
        if (triggered) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (onSingleTap) {
          onSingleTap();
        }
      },
    }),
    [checkMoveCancel, clearLongPress, registerTap, startLongPress]
  );

  return { getLogoTriggerProps };
}
