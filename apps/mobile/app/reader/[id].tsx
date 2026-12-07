import { useRouter } from "expo-router";
import { ReaderScreen } from "../../src/components/ReaderScreen";

const demoChapter = {
  bookTitle: "The Quiet Between",
  chapterTitle: "The House by the Water",
  chapterNumber: 1,
  body: `The house had not changed its mind about the sea.\n\nIt stood exactly where Amara remembered it, on a low shoulder of land above the water, windows clouded with salt and the blue door hanging slightly open. The path up from the road was crowded with grass. Somewhere in the reeds, a bird made the small, questioning sound of someone at the wrong address.\n\nShe set her suitcase down and listened.\n\nFor seven years, every call home had begun with the same careful weather report. The rain has stopped. The mango tree is heavy. Your mother says the roof is fine. Nobody had mentioned that the house had grown quieter, or that a person could leave a place so completely that even the silence learned to forget them.\n\nInside, the rooms smelled of cedar, warm dust, and the sea. On the table lay a stack of envelopes tied with red thread. Her name was written on the top one in a hand she knew at once.\n\nAmara did not untie it. Not yet.`,
};

export default function ReaderRoute() {
  const router = useRouter();
  return <ReaderScreen chapter={demoChapter} onBack={() => router.back()} onBookmark={() => {}} onPrevious={() => router.back()} onNext={() => router.push("/reader/1?chapter=2")} />;
}
