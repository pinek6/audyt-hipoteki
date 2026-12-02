'use client';

import { ImagePlus, Loader2 } from 'lucide-react';
import { pl } from '@/i18n/pl';
import { UPLOAD_ACCEPT } from '@/lib/loanDocument';

/** Result line under the drop zone: what was imported, or why nothing was. */
export interface UploadFeedback {
    text: string;
    isError: boolean;
}

interface ScreenshotDropzoneProps {
    isParsing: boolean;
    feedback: UploadFeedback | null;
    onFile: (file: File) => void;
}

export function ScreenshotDropzone({ isParsing, feedback, onFile }: ScreenshotDropzoneProps) {
    return (
        <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) onFile(file);
            }}
            className="flex h-full flex-col justify-center rounded-xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 p-3.5 text-center transition hover:border-emerald-400"
        >
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1">
                {isParsing ? (
                    <>
                        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
                        <span className="text-xs font-semibold text-emerald-800">{pl.screenshot.analyzing}</span>
                    </>
                ) : (
                    <>
                        <ImagePlus className="h-6 w-6 text-emerald-600" />
                        <span className="text-xs font-semibold text-slate-800">
                            {pl.screenshot.title}
                        </span>
                        <span className="text-[11px] text-slate-700">
                            <span className="text-emerald-700 underline">{pl.screenshot.chooseFile}</span>
                            {pl.screenshot.pasteInfix}
                            <kbd className="rounded border bg-white px-1 py-px text-[10px]">Ctrl+V</kbd>
                        </span>
                        <span className="text-[11px] font-medium text-slate-600">{pl.screenshot.documents}</span>
                        <span className="text-[11px] text-slate-500">{pl.screenshot.hint}</span>
                    </>
                )}
                <input
                    type="file"
                    accept={UPLOAD_ACCEPT}
                    className="hidden"
                    disabled={isParsing}
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onFile(file);
                        e.target.value = '';
                    }}
                />
            </label>

            {feedback && (
                <p
                    role={feedback.isError ? 'alert' : 'status'}
                    className={`mt-2 rounded-lg border bg-white px-2.5 py-1.5 text-[11px] ${
                        feedback.isError ? 'border-red-200 text-red-700' : 'border-sky-300 text-sky-800'
                    }`}
                >
                    {feedback.text}
                </p>
            )}
        </div>
    );
}
