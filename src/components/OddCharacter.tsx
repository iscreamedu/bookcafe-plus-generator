/**
 * 도서가 홀수 권일 때 마지막 칸(843x732)에 들어가는 캐릭터+말풍선.
 * 말풍선 문구가 포함된 통이미지(assets/{유형}/odd-figure.png)를 사용하며,
 * 에셋·위치는 CSS(.pv-page--{유형}) 스코프로 결정됩니다.
 */
export default function OddCharacter() {
  return (
    <div className="pv-odd">
      <div className="pv-odd__figure" />
    </div>
  );
}
