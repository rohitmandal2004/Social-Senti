/*
From Uiverse.io by FColombati - https://uiverse.io/FColombati/spotty-snake-82
MIT License, Copyright (c) FColombati (Francesco Colombati)
*/

import "./PillButton.css";

export default function PillButton({
  children,
  onClick,
  type = "button",
  size = "xs",
  active = false,
  disabled = false,
  title,
  ariaPressed,
  className = "",
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={ariaPressed}
      data-size={size}
      data-active={active ? "true" : "false"}
      className={`uiverse-pill-btn ${className}`}
    >
      <div className="uiverse-pill-outer">
        <div className="uiverse-pill-inner">
          <span className="uiverse-pill-label">{children}</span>
        </div>
      </div>
    </button>
  );
}
