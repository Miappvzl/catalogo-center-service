'use client';

import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { toast } from 'sonner';

interface CopyCouponButtonProps {
    code: string;
}

export default function CopyCouponButton({ code }: CopyCouponButtonProps) {
    const [copied, setCopied] = useState(false);

    const handleCopy = async () => {
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(code);
            } else {
                const textarea = document.createElement('textarea');
                textarea.value = code;
                textarea.style.position = 'fixed';
                textarea.style.opacity = '0';
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
            }
            setCopied(true);
            toast.success('Código copiado al portapapeles');
            setTimeout(() => setCopied(false), 2200);
        } catch {
            toast.error('No se pudo copiar automáticamente. Mantén presionado el código.');
        }
    };

    return (
        <button
            type="button"
            onClick={handleCopy}
            className="w-full h-10 rounded-xl bg-white hover:bg-neutral-100 border border-neutral-200/80 text-neutral-900 text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer"
        >
            {copied ? (
                <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">¡Código copiado!</span>
                </>
            ) : (
                <>
                    <Copy className="w-3.5 h-3.5 text-neutral-500" />
                    <span>Copiar código de descuento</span>
                </>
            )}
        </button>
    );
}