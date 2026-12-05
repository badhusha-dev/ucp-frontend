type LoadingLayout = 'cards' | 'table' | 'lines';
/** Placeholder shaped like the content that is on its way (a row of cards, a table or a few lines). */
export declare function LoadingState({ layout, rows, label }: {
    layout?: LoadingLayout;
    rows?: number;
    label?: string;
}): import("react").JSX.Element;
/** Nothing to show yet, said in words, with an optional next step. */
export declare function EmptyState({ title, hint, action, compact }: {
    title: string;
    hint?: string;
    action?: {
        label: string;
        onClick: () => void;
    };
    compact?: boolean;
}): import("react").JSX.Element;
/** A failed load, with what went wrong and a way to try again. */
export declare function ErrorState({ message, onRetry, title }: {
    message: string;
    onRetry?: () => void;
    title?: string;
}): import("react").JSX.Element;
export {};
