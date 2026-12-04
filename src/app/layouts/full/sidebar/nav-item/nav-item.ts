export interface NavItem {
    displayName?: string;
    disabled?: boolean;
    external?: boolean;
    twoLines?: boolean;
    chip?: boolean;
    iconName?: string;
    navCap?: string;
    chipContent?: string;
    chipClass?: string;
    subtext?: string;
    route?: string;
    children?: NavItem[];
    ddType?: string;
    subItemIcon?: boolean;
    /** Texto corto a la derecha (p. ej. "Sin dataset", código de área). DD-007 */
    hint?: string;
    /** Muestra el contador de imágenes pendientes de este tipo de imagen. DD-007 */
    pendingImageTypeId?: number;
}