// The approved icon-only mark; negative space follows the page colour.
export function AzantixMark() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 72 72" className="h-9 w-9 sm:h-10 sm:w-10">
      <defs>
        <mask id="azantix-header-mark" x="0" y="0" width="72" height="72" maskUnits="userSpaceOnUse">
          <circle cx="36" cy="34" r="30" fill="#fff" />
          <g fill="none" stroke="#000" strokeWidth="1.1">
            <circle cx="36" cy="34" r="25.5" />
            <circle cx="36" cy="34" r="22.3" />
            <circle cx="36" cy="34" r="19.2" />
          </g>
          <path d="M36 2 66.5 67.5H49C46 61 42 57 38.5 57C34 57 28 61 25.5 67.5H5.5Z" fill="#fff" />
          <path d="M36 4.9 64.6 66.3H49.8C46.8 60.2 42.7 55.7 38.5 55.7C33.3 55.7 27.2 60 24.6 66.3H7.4Z" fill="#000" />
          <path d="M36 15.2 58.7 63.3H52L45 49.7C33.5 53.1 26.8 58.1 23 63.3H13.3Z" fill="#fff" />
          <path d="M36 25.2C38.3 29.3 42.9 29.1 43.1 34.1C43.3 37.1 41.1 39.8 39.1 40.7C42.8 36 39 32.8 37 32.2L36.1 41.2C35.8 45.2 30.4 47.7 27.7 45.9C24.9 44 26.9 40.2 30.4 38.8C31.9 38.2 33.2 38.2 34.1 38.8Z" fill="#000" />
          <path d="M19.8 54.5 46.8 42.1 17.8 57.9Z" fill="#000" />
          <path d="M25.5 67.5C28 61 34 57 38.5 57C42 57 46 61 49 67.5V72H25.5Z" fill="#000" />
        </mask>
      </defs>
      <path d="M0 0h72v72H0z" fill="currentColor" mask="url(#azantix-header-mark)" />
    </svg>
  );
}
