import { Body, Controller, Get, Post, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { EnderecoDoPontoUsecase, PontoDoEnderecoUsecase } from "src/@modules/servicos/localizacao/localizacao.usecases";

@Controller("servicos/app/localizacao")
export class AppLocalizacaoController {
  constructor(
    readonly enderecoDoPonto: EnderecoDoPontoUsecase,
    readonly pontoDoEndereco: PontoDoEnderecoUsecase,
  ) {}

  /** Endereço do ponto (GPS do aparelho ou pino do mapa); `endereco: null` se não há nada ali. */
  @Get("endereco")
  async endereco(@Req() req: any, @Query("latitude") latitude: string, @Query("longitude") longitude: string, @Res() res: Response) {
    return res.status(200).json({ endereco: await this.enderecoDoPonto.execute(req.companyUuid, req.userUuid, latitude, longitude) });
  }

  /** Latitude e longitude do endereço digitado; `local: null` se nada foi achado. POST para o endereço não ir na URL. */
  @Post("ponto")
  async ponto(@Req() req: any, @Body() body: any, @Res() res: Response) {
    return res.status(200).json({ local: await this.pontoDoEndereco.execute(req.companyUuid, req.userUuid, body) });
  }
}
