package drones.dto.usuarios;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;

public record ResetarSenhaDTO(

    @NotBlank(message = "Email é obrigatório")
    @Email(message = "Email inválido")
    @Pattern(regexp = "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", message = "Email inválido")
    String email,

    @NotBlank(message = "Código de verificação é obrigatório")
    @Pattern(regexp = "^\\d{6}$", message = "O código deve conter 6 dígitos numéricos")
    String token,

    @NotBlank(message = "Nova senha é obrigatória")
    @Pattern(regexp = ".{6,}", message = "A nova senha deve ter no mínimo 6 caracteres")
    String novaSenha

) {}
