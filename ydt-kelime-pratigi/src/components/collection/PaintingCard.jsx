import Icon from "../Icon";
import { RARITIES, paintingPosition, paintingUrl } from "../../constants/paintings";
import "./collection.css";

/** Koleksiyon kartı. copies 0 ise kart henüz kazanılmamıştır: adı ve görseli gizli kalır. */
export default function PaintingCard({ painting, copies = 1, large = false }) {
  const rarity = RARITIES[painting.rarity];
  const owned = copies > 0;
  return (
    <article className={`art-card is-${painting.rarity}${owned ? "" : " is-locked"}${large ? " is-large" : ""}`}>
      <div className="art-card-image">
        {owned ? (
          <img
            src={paintingUrl(painting, large ? 960 : 500)}
            alt={`${painting.title}, ${painting.artist}`}
            style={{ objectPosition: paintingPosition(painting) }}
            loading={large ? "eager" : "lazy"}
          />
        ) : (
          <Icon name="lock" size={26} />
        )}
        {copies > 1 ? <span className="art-card-copies" title={`${copies} kez kazandın`}>×{copies}</span> : null}
      </div>
      <div className="art-card-body">
        <span className="art-card-rarity">{rarity.label}</span>
        <h3>{owned ? painting.title : "Gizli tablo"}</h3>
        <p>{owned ? `${painting.artist}, ${painting.year}` : "Bulmacayı çözerek kazan"}</p>
        <span className="art-card-value"><Icon name="star" size={13} /> {owned ? painting.value : "?"}</span>
      </div>
    </article>
  );
}
