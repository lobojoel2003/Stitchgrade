export interface Toast {
	id: number;
	message: string;
	kind: 'info' | 'ok' | 'error';
	action?: { label: string; run: () => void };
}

let next = 1;

class Toasts {
	items = $state<Toast[]>([]);

	show(message: string, kind: Toast['kind'] = 'info', action?: Toast['action'], ms = 4200) {
		const t: Toast = { id: next++, message, kind, action };
		this.items.push(t);
		setTimeout(() => this.dismiss(t.id), ms);
	}

	dismiss(id: number) {
		this.items = this.items.filter((t) => t.id !== id);
	}
}

export const toasts = new Toasts();
