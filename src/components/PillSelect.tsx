"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export interface PillSelectOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
}

export interface PillSelectProps<T extends string = string> {
  readonly id?: string;
  readonly ariaLabel: string;
  readonly ariaLabelledBy?: string;
  readonly value: T;
  readonly options: readonly PillSelectOption<T>[];
  readonly onChange: (value: T) => void;
  readonly variant?: "soft" | "outline";
  readonly size?: "sm" | "md";
  readonly className?: string;
  readonly menuWidthClass?: string;
  readonly align?: "left" | "right";
}

export function PillSelect<T extends string = string>({
  id,
  ariaLabel,
  ariaLabelledBy,
  value,
  options,
  onChange,
  variant = "soft",
  size = "md",
  className,
  menuWidthClass,
  align = "left",
}: PillSelectProps<T>) {
  const fallbackLabelId = useId();
  const valueId = useId();
  const listboxId = useId();
  const labelId = ariaLabelledBy ?? fallbackLabelId;

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selectedLabel =
    options.find((option) => option.value === value)?.label ??
    options[0]?.label ??
    "";

  const [open, setOpen] = useState(false);
  const [menuSpace, setMenuSpace] = useState({ upward: false, height: 288 });
  const [highlightedIndex, setHighlightedIndex] = useState<number>(selectedIndex);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const optionRefs = useRef<(HTMLDivElement | null)[]>([]);

  function computeDirection() {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const root = getComputedStyle(document.documentElement);
    const spaceBelow = window.innerHeight - rect.bottom - (parseFloat(root.scrollPaddingBottom) || 0);
    const spaceAbove = rect.top - (parseFloat(root.scrollPaddingTop) || 0);
    const upward = spaceBelow < 240 && spaceAbove > spaceBelow;
    setMenuSpace({ upward, height: Math.max(88, (upward ? spaceAbove : spaceBelow) - 8) });
  }

  function openMenu(initialIndex: number) {
    computeDirection();
    setHighlightedIndex(initialIndex);
    setOpen(true);
  }

  function toggleOpen() {
    if (open) {
      setOpen(false);
      return;
    }
    openMenu(selectedIndex);
  }

  function selectOption(nextValue: T) {
    onChange(nextValue);
    setOpen(false);
    buttonRef.current?.focus();
  }

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      if (
        rootRef.current &&
        event.target instanceof Node &&
        !rootRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleDocumentKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleDocumentKeyDown);
    window.addEventListener("resize", computeDirection);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
      window.removeEventListener("resize", computeDirection);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    optionRefs.current[highlightedIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, highlightedIndex]);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (options.length === 0) {
      return;
    }

    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        openMenu(selectedIndex);
        return;
      }
      if (event.key === "Home") {
        event.preventDefault();
        openMenu(0);
        return;
      }
      if (event.key === "End") {
        event.preventDefault();
        openMenu(options.length - 1);
      }
      return;
    }

    switch (event.key) {
      case "ArrowDown": {
        event.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % options.length);
        break;
      }
      case "ArrowUp": {
        event.preventDefault();
        setHighlightedIndex(
          (prev) => (prev - 1 + options.length) % options.length,
        );
        break;
      }
      case "Home": {
        event.preventDefault();
        setHighlightedIndex(0);
        break;
      }
      case "End": {
        event.preventDefault();
        setHighlightedIndex(options.length - 1);
        break;
      }
      case "Enter":
      case " ": {
        event.preventDefault();
        const option = options[highlightedIndex];
        if (option) {
          selectOption(option.value);
        }
        break;
      }
      case "Escape": {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        break;
      }
      case "Tab": {
        setOpen(false);
        break;
      }
      default:
        break;
    }
  }

  const triggerVariantClass =
    variant === "soft"
      ? open
        ? "border border-sage-border bg-canvas ring-2 ring-sage"
        : "border border-transparent bg-surface hover:bg-sage"
      : open
        ? "border border-navy bg-surface"
        : "border border-line-strong bg-canvas hover:border-navy/35 hover:bg-surface";

  const activeDescendantId =
    open && options[highlightedIndex]
      ? `${listboxId}-opt-${highlightedIndex}`
      : undefined;

  return (
    <div
      ref={rootRef}
      className={className ? `relative ${className}` : "relative"}
    >
      {!ariaLabelledBy ? (
        <span id={fallbackLabelId} className="sr-only">
          {ariaLabel}
        </span>
      ) : null}
      <button
        ref={buttonRef}
        type="button"
        id={id}
        role="combobox"
        aria-labelledby={`${labelId} ${valueId}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeDescendantId}
        onClick={toggleOpen}
        onKeyDown={handleKeyDown}
        className={`inline-flex min-h-11 w-full items-center justify-between gap-2.5 rounded-xl px-4 py-2 text-left font-semibold text-navy transition-[background-color,border-color,box-shadow,scale] duration-200 motion-safe:active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-field-green focus-visible:outline-offset-2 ${
          size === "sm" ? "text-xs" : "text-sm"
        } ${triggerVariantClass}`}
      >
        <span id={valueId} className="min-w-0 flex-1 leading-snug sm:truncate">
          {selectedLabel}
        </span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div
          id={listboxId}
          role="listbox"
          aria-labelledby={labelId}
          onKeyDown={handleKeyDown}
          style={{ maxHeight: `min(18rem, ${menuSpace.height}px)` }}
          className={`absolute z-50 min-w-full overflow-y-auto rounded-[20px] p-1.5 jejak-glass-panel jejak-popover-in ${
            menuSpace.upward ? "bottom-full mb-2" : "top-full mt-2"
          } ${align === "right" ? "right-0" : "left-0"} ${
            menuWidthClass ?? "w-max max-w-[min(92vw,24rem)] min-w-full"
          }`}
        >
          {options.map((option, idx) => {
            const isSelected = option.value === value;
            return (
              <div
                key={option.value}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={isSelected}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => selectOption(option.value)}
                className={`flex min-h-11 w-full cursor-pointer select-none items-center justify-between gap-2.5 rounded-xl px-3.5 py-2 text-left transition-colors ${
                  size === "sm" ? "text-xs" : "text-sm"
                } ${
                  isSelected
                    ? "bg-sage font-semibold text-field-green-dark"
                    : highlightedIndex === idx
                      ? "bg-surface font-medium text-navy"
                      : "font-medium text-navy hover:bg-surface"
                }`}
              >
                <span className="min-w-0 flex-1 leading-snug">
                  {option.label}
                </span>
                {isSelected ? (
                  <Check
                    size={14}
                    aria-hidden="true"
                    className="shrink-0 text-field-green-dark"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
