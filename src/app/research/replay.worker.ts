import { priority } from '@/lib/market-lab/comparison';
import { study, type History, type Selection } from '@/lib/market-lab/study';

// Compute the requested horizon first and stream the other rows as they finish.
// No network requests, OpenAI access or persistent copies of the archive here.
self.onmessage = ({data}: MessageEvent<{archive:History; selection:Selection}>) => {
  const {archive,selection} = data;
  for (const horizon of priority(selection.market, selection.horizon)) {
    self.postMessage(study(archive, {...selection, horizon}));
  }
  self.close();
};
