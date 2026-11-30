// Drag-to-reorder by a handle (batch A). No library: plain pointer events, so it works
// with a finger, a mouse or a pen. Dragging only starts from the handle, so normal
// scrolling of the page is untouched. Rows being ordered carry data-order-id="…".

export interface DragOptions {
	id: string;
	onstart: (id: string) => void;
	/** The pointer is over another row: move the dragged one there. */
	onover: (overId: string) => void;
	/** Let go: save the order. */
	ondrop: () => void;
}

export function dragHandle(node: HTMLElement, options: DragOptions) {
	let o = options;
	node.style.touchAction = 'none';

	function move(e: PointerEvent) {
		const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-order-id]');
		const over = el?.dataset.orderId;
		if (over && over !== o.id) o.onover(over);
	}
	function up(e: PointerEvent) {
		node.removeEventListener('pointermove', move);
		node.removeEventListener('pointerup', up);
		node.removeEventListener('pointercancel', up);
		if (node.hasPointerCapture(e.pointerId)) node.releasePointerCapture(e.pointerId);
		o.ondrop();
	}
	function down(e: PointerEvent) {
		if (e.button !== 0) return;
		e.preventDefault();
		node.setPointerCapture(e.pointerId);
		o.onstart(o.id);
		node.addEventListener('pointermove', move);
		node.addEventListener('pointerup', up);
		node.addEventListener('pointercancel', up);
	}
	node.addEventListener('pointerdown', down);

	return {
		update(next: DragOptions) {
			o = next;
		},
		destroy() {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointermove', move);
			node.removeEventListener('pointerup', up);
			node.removeEventListener('pointercancel', up);
		}
	};
}
