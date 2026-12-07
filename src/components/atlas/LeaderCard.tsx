import { ArrowUpRight, Crown, Landmark } from "lucide-react";
import type { Leader } from "@/lib/atlas-types";
import { formatDate } from "@/lib/atlas-types";

interface LeaderCardProps {
  leader: Leader;
  role: "state" | "government" | "both";
}

const roleLabels = {
  state: "Chefe de Estado",
  government: "Chefe de Governo",
  both: "Chefe de Estado e de Governo",
};

export function LeaderCard({ leader, role }: LeaderCardProps) {
  const RoleIcon = role === "state" ? Crown : Landmark;
  const initials = leader.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");

  return (
    <article className="leader-card">
      <div className="leader-card__role">
        <RoleIcon aria-hidden="true" />
        <span>{roleLabels[role]}</span>
      </div>
      <div className="leader-card__identity">
        {leader.image ? (
          <img src={leader.image} alt="" className="leader-card__portrait" loading="lazy" />
        ) : (
          <span className="leader-card__portrait leader-card__portrait--fallback" aria-hidden="true">
            {initials}
          </span>
        )}
        <div>
          <h3>{leader.name}</h3>
          <p>Desde {formatDate(leader.since, "short")}</p>
        </div>
      </div>
      <div className="leader-card__party">
        <span>Partido</span>
        <strong>{leader.parties.length ? leader.parties.join(" · ") : "Sem filiação registrada"}</strong>
      </div>
      <a href={leader.wikidata} target="_blank" rel="noreferrer" className="leader-card__source">
        Ver registro na fonte <ArrowUpRight aria-hidden="true" />
      </a>
    </article>
  );
}
