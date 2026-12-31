import { Body, Controller, Delete, Get, Param, Patch, Post, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { LocaisSalvosUsecase } from "src/@modules/servicos/locaisSalvos/locaisSalvos.usecases";

@Controller("servicos/app/locais")
export class AppLocaisSalvosController {
  constructor(readonly locais: LocaisSalvosUsecase) {}

  /** Os locais salvos e os últimos usados em pedidos. */
  @Get()
  async listar(@Req() req: any, @Res() res: Response) {
    const [locais, recentes] = await Promise.all([
      this.locais.listar(req.companyUuid, req.userUuid),
      this.locais.recentes(req.companyUuid, req.userUuid),
    ]);
    return res.status(200).json({ locais, recentes });
  }

  @Post()
  async salvar(@Req() req: any, @Body() body: any, @Res() res: Response) {
    return res.status(201).json({ local: await this.locais.salvar(req.companyUuid, req.userUuid, body) });
  }

  @Patch(":uuid")
  async renomear(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    return res.status(200).json({ local: await this.locais.renomear(req.companyUuid, req.userUuid, uuid, body?.nome) });
  }

  @Delete(":uuid")
  async excluir(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    await this.locais.excluir(req.companyUuid, req.userUuid, uuid);
    return res.status(204).send();
  }
}
