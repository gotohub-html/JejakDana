"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

export interface PillSelectOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
}

export interface PillSelectProps<T extends string = string> {
  readonly id?: string;
  readonly ariaLabel: string;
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
  value,
  options,
  onChange,
  variant = "soft",
  size = "md",
  className,
  menuWidthClass,
  align = "left",
}: PillSelectProps<T>) {
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selectedLabel =
    options.find((option) => option.value === value)?.label ??
    options[0]?.label ??
    "";

  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(selectedIndex);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function computeDirection() {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) {
      setOpenUpward(false);
      return;
    }
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    setOpenUpward(spaceBelow < 240 && spaceAbove > 260);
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
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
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
        ? "border border-[#D1E2CF] bg-white/95 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] ring-2 ring-[#EBF3EA]"
        : "border border-transparent bg-[#F4F7F5]/85 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] hover:bg-[#EBF3EA]/90"
      : open
        ? "border border-[#0B1F3B] bg-[#F4F7F5]/95 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
        : "border border-[#DCE3DF] bg-white/85 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] hover:border-[#0B1F3B]/35 hover:bg-[#F4F7F5]/90";

  return (
    <div
      ref={rootRef}
      className={className ? `relative ${className}` : "relative"}
    >
      <button
        ref={buttonRef}
        type="button"
        id={id}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggleOpen}
        onKeyDown={handleKeyDown}
        className={`inline-flex h-11 w-full items-center justify-between gap-2.5 rounded-full px-4 text-left font-semibold text-navy transition-all duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#4E9A47] focus-visible:outline-offset-2 ${
          size === "sm" ? "text-xs" : "text-sm"
        } ${triggerVariantClass}`}
      >
        <span className="min-w-0 flex-1 truncate leading-normal">
          {selectedLabel}
        </span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`shrink-0 text-[#576271] transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          data-lenis-prevent
          onKeyDown={handleKeyDown}
          className={`absolute z-50 min-w-full max-h-72 overflow-y-auto rounded-[20px] p-1.5 jejak-glass-panel jejak-popover-in ${
            openUpward ? "bottom-full mb-2" : "top-full mt-2"
          } ${align === "right" ? "right-0" : "left-0"} ${
            menuWidthClass ?? "w-max max-w-[min(92vw,24rem)] min-w-full"
          }`}
        >
          {options.map((option, idx) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => selectOption(option.value)}
                className={`flex min-h-10 w-full items-center justify-between gap-2.5 rounded-[14px] px-3.5 py-2 text-left transition-colors ${
                  size === "sm" ? "text-xs" : "text-sm"
                } ${
                  isSelected
                    ? "bg-[#EBF3EA] font-semibold text-[#256B28]"
                    : highlightedIndex === idx
                      ? "bg-[#F4F7F5] font-medium text-navy"
                      : "font-medium text-navy hover:bg-[#F4F7F5]"
                }`}
              >
                <span className="min-w-0 flex-1 leading-snug">
                  {option.label}
                </span>
                {isSelected ? (
                  <Check
                    size={14}
                    aria-hidden="true"
                    className="shrink-0 text-[#256B28]"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
