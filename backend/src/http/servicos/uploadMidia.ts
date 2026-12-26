import { CallHandler, ExecutionContext, Injectable, NestInterceptor, PayloadTooLargeException } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { catchError, Observable, throwError } from "rxjs";
import { limiteMidiaBytes } from "src/@modules/servicos/arquivos/arquivos.service";
import { ApiError } from "src/@modules/shared/apiError";

/** Troca o 413 do multer (acima do maior limite entre as mídias) pelo 400 em português do módulo. */
@Injectable()
export class MidiaGrandeInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler<unknown>): Observable<unknown> {
    return next
      .handle()
      .pipe(
        catchError((erro: unknown) =>
          throwError(() => (erro instanceof PayloadTooLargeException ? new ApiError("Arquivo maior que o permitido", 400) : erro)),
        ),
      );
  }
}

/** Foto, vídeo ou áudio do app no campo `arquivo` (multipart); o limite de cada mídia é conferido no serviço. */
export const UPLOAD_MIDIA = FileInterceptor("arquivo", { limits: { fileSize: limiteMidiaBytes() + 1, files: 1 } });
