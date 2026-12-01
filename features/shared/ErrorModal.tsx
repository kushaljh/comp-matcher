// "Something went wrong" is a modal, not a line of red text.
//
// An error a dancer can act on ("That invite code is not valid…", "Only one
// contact per platform…") stays inline, next to the thing that failed. An
// error they can't act on — no connection, a server error, anything
// technical — interrupts with this modal instead: a clear title, what was
// being attempted, and a way to try again. Which is which is decided in one
// place, readableMessage() in ./userMessage.ts.
//
// Two ways in:
//   useReportError()  for catch blocks and mutation onError handlers. Returns
//                     the readable text to show inline, or opens the modal
//                     and returns null.
//   useErrorModalFor() for an error read during render (a failed query or
//                     mutation). Opens the modal once per new error and
//                     returns the readable text, or null.
//
// One modal at a time. A report from a catch block while it is open is
// dropped (a burst of failing requests shows one interruption); an error read
// during render waits and is shown once the open modal closes.

import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { CANT_REACH_SERVER, isNetworkFailure, readableMessage } from './userMessage';

type ModalRequest = { body: string; retry?: () => void };

type ErrorModalApi = { open: (request: ModalRequest) => boolean; isOpen: boolean };
const ErrorModalContext = createContext<ErrorModalApi>({ open: () => false, isOpen: false });

/** "Couldn't send your feedback." -> "Couldn't send your feedback. Please try again." */
function withTryAgain(text: string): string {
  const trimmed = text.trim();
  // Already tells them what to do next ("…Please choose another.").
  if (/try again|please/i.test(trimmed)) return trimmed;
  return `${trimmed.replace(/[.!]?$/, '.')} Please try again.`;
}

function bodyFor(err: unknown, context: string): string {
  return isNetworkFailure(err) ? CANT_REACH_SERVER : withTryAgain(context);
}

export function ErrorModalProvider({ children }: { children: React.ReactNode }) {
  const { colors, fonts, fs, radii } = useTheme();
  const [request, setRequest] = useState<ModalRequest | null>(null);
  // Mirrors `request` synchronously, so open() can answer "did it open?".
  const current = useRef<ModalRequest | null>(null);

  const open = useCallback((next: ModalRequest) => {
    if (current.current) return false;
    current.current = next;
    setRequest(next);
    return true;
  }, []);
  const close = useCallback(() => {
    current.current = null;
    setRequest(null);
  }, []);
  const retry = useCallback(() => {
    const again = current.current?.retry;
    close();
    again?.();
  }, [close]);
  const api = useMemo(() => ({ open, isOpen: request !== null }), [open, request]);

  return (
    <ErrorModalContext.Provider value={api}>
      {children}
      <Modal visible={request !== null} transparent animationType="fade" onRequestClose={close}>
        <View style={[styles.backdrop, { backgroundColor: colors.scrim }]}>
          <View
            accessibilityRole="alert"
            aria-modal
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.cardLine, borderRadius: radii.rSm },
            ]}
          >
            <Text
              accessibilityRole="header"
              style={{ fontFamily: fonts.display, fontSize: fs(20), letterSpacing: 0.6, color: colors.ink }}
            >
              Something went wrong
            </Text>
            <Text style={{ fontFamily: fonts.body, fontSize: fs(15), lineHeight: fs(22), color: colors.ink2 }}>
              {request?.body}
            </Text>
            <View style={styles.actions}>
              {request?.retry ? (
                <Pressable
                  onPress={retry}
                  accessibilityRole="button"
                  style={[styles.button, { backgroundColor: colors.brass, borderColor: colors.brass, borderRadius: radii.pill }]}
                >
                  <Text style={[styles.buttonText, { fontFamily: fonts.condensedSemi, fontSize: fs(14), color: colors.bg }]}>
                    Try again
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={close}
                accessibilityRole="button"
                style={[
                  styles.button,
                  request?.retry
                    ? { borderColor: colors.line, borderRadius: radii.pill }
                    : { backgroundColor: colors.brass, borderColor: colors.brass, borderRadius: radii.pill },
                ]}
              >
                <Text
                  style={[
                    styles.buttonText,
                    { fontFamily: fonts.condensedSemi, fontSize: fs(14), color: request?.retry ? colors.ink : colors.bg },
                  ]}
                >
                  {request?.retry ? 'Close' : 'OK'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ErrorModalContext.Provider>
  );
}

/**
 * For catch blocks and onError handlers. `context` names what was being done
 * ("Couldn't send your feedback.") and becomes the modal's body.
 */
export function useReportError() {
  const { open } = useContext(ErrorModalContext);
  return useCallback(
    (err: unknown, context = "That didn't work.", retry?: () => void): string | null => {
      const readable = readableMessage(err);
      if (readable) return readable;
      open({ body: bodyFor(err, context), retry });
      return null;
    },
    [open]
  );
}

/**
 * For an error read during render. `reload: true` gives the modal a
 * "Try again" that refetches the screen's queries — for screens that failed
 * to load at all.
 */
export function useErrorModalFor(
  error: unknown,
  context: string,
  options: { reload?: boolean } = {}
): string | null {
  const { open, isOpen } = useContext(ErrorModalContext);
  const queryClient = useQueryClient();
  const reported = useRef<unknown>(null);
  const { reload = false } = options;

  useEffect(() => {
    if (!error || reported.current === error) return;
    if (readableMessage(error)) {
      reported.current = error;
      return;
    }
    // Another error's modal is showing: wait. `isOpen` is a dependency, so
    // this runs again when it closes, and only then counts as reported.
    if (isOpen) return;
    const opened = open({
      body: bodyFor(error, context),
      retry: reload ? () => void queryClient.refetchQueries({ type: 'active' }) : undefined,
    });
    if (opened) reported.current = error;
  }, [error, context, reload, open, isOpen, queryClient]);

  return readableMessage(error);
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderWidth: 1,
    padding: 22,
    gap: 12,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  button: {
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 20,
    minWidth: 96,
    alignItems: 'center',
  },
  buttonText: {
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
});
