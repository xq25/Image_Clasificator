import { User } from "./User";
import { Sex } from "./ms-clasificator/Patient/Patient";

/** POST /api/public/security/register: usuario y paciente en una sola petición (ADR-016). */
export interface RegisterRequest {
    user: User;
    patient: {
        document: string;  // CC o TI seguido de 6 a 11 dígitos
        dob: string;       // yyyy-MM-dd
        sex: Sex;
    };
}
