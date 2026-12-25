/**
 * Opens the code of a worker without losing a message. That code waits for its library of triangles before it runs, and what the
 * page says meanwhile would be gone. So the file where a worker starts has nothing but this, and loads the rest afterwards.
 */
export function openWorker<Message>(load: () => Promise<{ receive(message: Message): void }>): void {
  const early: Message[] = [];
  let hear = (message: Message): void => void early.push(message);
  self.addEventListener("message", ({ data }: MessageEvent<Message>) => hear(data));
  load().then(({ receive }) => {
    hear = receive;
    early.forEach(receive);
  }, (error: unknown) => {
    // Only an error outside of a promise reaches the page.
    setTimeout(() => {
      throw error;
    });
  });
}
