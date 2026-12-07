export type FreeBook = {
  id: string;
  title: string;
  author: string;
  genre: string;
  color: "sand" | "moss" | "violet";
  synopsis: string;
  ageNote: string;
  standardEbooksUrl: string;
  readerUrl: string;
};

// Classic novels whose edition pages identify them as US public domain.
// We link readers to the source edition; copyright status can differ by country.
export const freeBooks: FreeBook[] = [
  {
    id: "the-wonderful-wizard-of-oz",
    title: "The Wonderful Wizard of Oz",
    author: "L. Frank Baum",
    genre: "FAMILY ADVENTURE",
    color: "sand",
    synopsis: "Dorothy and Toto are swept from Kansas into a marvelous land of witches, friendship, and brave journeys home.",
    ageNote: "Children’s classic · fantasy peril",
    standardEbooksUrl: "https://standardebooks.org/ebooks/l-frank-baum/the-wonderful-wizard-of-oz",
    readerUrl: "https://standardebooks.org/ebooks/l-frank-baum/the-wonderful-wizard-of-oz/text/single-page",
  },
  {
    id: "alices-adventures-in-wonderland",
    title: "Alice’s Adventures in Wonderland",
    author: "Lewis Carroll",
    genre: "FANTASY",
    color: "violet",
    synopsis: "Follow Alice down the rabbit hole into a playful world of riddles, curious creatures, and upside-down logic.",
    ageNote: "Children’s classic · whimsical peril",
    standardEbooksUrl: "https://standardebooks.org/ebooks/lewis-carroll/alices-adventures-in-wonderland/john-tenniel",
    readerUrl: "https://standardebooks.org/ebooks/lewis-carroll/alices-adventures-in-wonderland/john-tenniel/text/single-page",
  },
  {
    id: "anne-of-green-gables",
    title: "Anne of Green Gables",
    author: "L. M. Montgomery",
    genre: "COMING OF AGE",
    color: "moss",
    synopsis: "An imaginative orphan arrives at Green Gables and slowly wins a place in the hearts of a small island community.",
    ageNote: "Children’s classic · family themes",
    standardEbooksUrl: "https://standardebooks.org/ebooks/l-m-montgomery/anne-of-green-gables",
    readerUrl: "https://standardebooks.org/ebooks/l-m-montgomery/anne-of-green-gables/text/single-page",
  },
  {
    id: "the-secret-garden",
    title: "The Secret Garden",
    author: "Frances Hodgson Burnett",
    genre: "FAMILY FICTION",
    color: "moss",
    synopsis: "A lonely child discovers a locked garden and, with new friends, helps it—and their lives—bloom again.",
    ageNote: "Children’s classic · grief and illness",
    standardEbooksUrl: "https://standardebooks.org/ebooks/frances-hodgson-burnett/the-secret-garden",
    readerUrl: "https://standardebooks.org/ebooks/frances-hodgson-burnett/the-secret-garden/text/single-page",
  },
];

export function getFreeBook(id: string) {
  return freeBooks.find((book) => book.id === id);
}
