import type { Book } from '../types';
import BookCard from './BookCard';
import OddCharacter from './OddCharacter';

interface Props {
  books: Book[];
  onUpdateBook: (id: string, patch: Partial<Book>) => void;
}

/** 2열 고정 카드 그리드. 홀수 권이면 마지막 칸에 캐릭터 배치 */
export default function BookGrid({ books, onUpdateBook }: Props) {
  const isOdd = books.length % 2 === 1;

  return (
    <div className="pv-grid">
      {books.map((book) => (
        <BookCard
          key={book.id}
          book={book}
          onUpdate={(patch) => onUpdateBook(book.id, patch)}
        />
      ))}
      {isOdd && <OddCharacter />}
    </div>
  );
}
