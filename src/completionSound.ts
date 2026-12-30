type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

// Prepare audio in the click handler so browsers can associate it with the gesture.
export function prepareCompletionSound(): (play: boolean) => void {
  const Audio = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
  if (!Audio) return () => {};
  let context: AudioContext;
  let ready: Promise<void>;
  try {
    context = new Audio();
    ready = context.state === 'suspended' ? context.resume() : Promise.resolve();
  } catch (error) {
    console.warn('Could not prepare check-in sound:', error);
    return () => {};
  }
  // Attach a handler immediately, even while the check-in is being saved.
  void ready.catch(error => console.warn('Could not enable check-in sound:', error));
  return play => {
    void (async () => {
      try {
        if (play) {
          await ready;
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = 'sine';
          oscillator.frequency.value = 660;
          gain.gain.setValueAtTime(0.06, context.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.16);
          oscillator.connect(gain);
          gain.connect(context.destination);
          oscillator.onended = () => { void context.close().catch(error => console.warn('Could not close check-in sound:', error)); };
          oscillator.start();
          oscillator.stop(context.currentTime + 0.16);
        } else {
          await context.close();
        }
      } catch (error) {
        console.warn('Could not play check-in sound:', error);
        if (context.state !== 'closed') {
          await context.close().catch(closeError => console.warn('Could not close check-in sound:', closeError));
        }
      }
    })();
  };
}
