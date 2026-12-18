/*
From Uiverse.io by dexter-st - https://uiverse.io/dexter-st/young-newt-20
MIT License, Copyright (c) dexter-st
*/

import "./ActionButton.css";

function renderAnimatedLetters(text) {
  return Array.from(text).map((char, index) => (
    <span
      key={`${index}-${char}`}
      className="uiverse-gen-letter"
      style={{ animationDelay: `${index * 0.08}s` }}
    >
      {char === " " ? "\u00A0" : char}
    </span>
  ));
}

export default function ActionButton({
  label,
  activeLabel,
  isLoading = false,
  type = "button",
  disabled = false,
  onClick,
  className = "",
}) {
  const secondaryText = activeLabel || label;
  const spacerText =
    label.length >= secondaryText.length ? label : secondaryText;

  return (
    <div className={`uiverse-gen-wrapper ${className}`}>
      <button
        type={type}
        disabled={disabled}
        onClick={onClick}
        data-loading={isLoading ? "true" : "false"}
        className="uiverse-gen-btn"
      >
        <div className="uiverse-gen-txt-wrapper">
          <span className="invisible pointer-events-none select-none" aria-hidden="true">
            {spacerText}
          </span>
          <div className="uiverse-gen-txt-1">{renderAnimatedLetters(label)}</div>
          <div className="uiverse-gen-txt-2">
            {renderAnimatedLetters(secondaryText)}
          </div>
        </div>
      </button>
    </div>
  );
}
