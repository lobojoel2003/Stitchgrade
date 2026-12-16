/** Imperative handle exposed by the template editor (bound with `bind:api`). */
export interface TemplateEditorApi {
	/** Insert text at the caret */
	insert(text: string): void;
}
