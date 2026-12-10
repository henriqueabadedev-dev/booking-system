export interface StudioLogoProps {
  variant?: "on-light" | "on-dark";
  className?: string;
}

/**
 * Pure architectural arched mirror & precision crest emblem.
 */
export function StudioLogo({
  variant = "on-light",
  className = "h-9 w-9",
}: StudioLogoProps) {
  const stroke = variant === "on-light" ? "#161412" : "#F6F3ED";
  const brass = "#B07D3C";

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Brushed brass arched studio mirror silhouette */}
      <path
        d="M9 17C9 10.9249 13.9249 6 20 6C26.0751 6 31 10.9249 31 17V34H9V17Z"
        stroke={stroke}
        strokeWidth="2"
      />
      <path
        d="M13 17.5C13 13.634 16.134 10.5 20 10.5C23.866 10.5 27 13.634 27 17.5V30H13V17.5Z"
        stroke={brass}
        strokeWidth="1.6"
      />
      {/* Precision vertical & diagonal shear mark */}
      <path d="M20 14V27" stroke={stroke} strokeWidth="1.8" />
      <circle cx="20" cy="20.5" r="2.3" fill={brass} />
    </svg>
  );
}
